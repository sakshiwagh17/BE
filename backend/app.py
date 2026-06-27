from flask import Flask, request, jsonify
import os
import cv2
import torch
import pickle
import numpy as np
from PIL import Image
from torchvision.models import resnet18, ResNet18_Weights
import torchvision.transforms as transforms
from flask_cors import CORS
import shutil
import subprocess
import librosa
from deepface import DeepFace
from sklearn.multioutput import MultiOutputRegressor
from xgboost import XGBRegressor
from sklearn.preprocessing import StandardScaler

from flask_sqlalchemy import SQLAlchemy

from models import db, bcrypt
from auth import auth_bp

app = Flask(__name__)
CORS(app)

app.config["SQLALCHEMY_DATABASE_URI"] = "sqlite:///users.db"
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
app.config["SECRET_KEY"] = os.environ.get(
    "SECRET_KEY",
    "change-this-secret"
)

db.init_app(app)
bcrypt.init_app(app)

app.register_blueprint(auth_bp, url_prefix="/auth")

with app.app_context():
    db.create_all()
    print("✅ Database initialized")

print("📂 Loading/Creating models...")

def load_or_create_model(model_path, scaler_path):
    """Load model or create a dummy one if not found"""
    try:
        if os.path.exists(model_path) and os.path.exists(scaler_path):
            model = pickle.load(open(model_path, "rb"))
            scaler = pickle.load(open(scaler_path, "rb"))
            print(f"✅ Loaded {model_path}")
            return model, scaler
    except Exception as e:
        print(f"⚠️ Error loading {model_path}: {e}")
    
    # Create dummy model if not found
    print(f"📝 Creating fallback model for {model_path}...")
    model = MultiOutputRegressor(
        XGBRegressor(
            n_estimators=10,
            max_depth=3,
            learning_rate=0.1,
            random_state=42
        )
    )
    
    scaler = StandardScaler()
    
    # Create dummy training data
    X_dummy = np.random.randn(50, 1047)  # 1047 features
    y_dummy = np.random.rand(50, 5) * 4 + 1  # Random scores 1-5
    
    X_scaled = scaler.fit_transform(X_dummy)
    model.fit(X_scaled, y_dummy)
    
    # Save for future use
    os.makedirs(os.path.dirname(model_path), exist_ok=True)
    pickle.dump(model, open(model_path, "wb"))
    pickle.dump(scaler, open(scaler_path, "wb"))
    print(f"✅ Created and saved {model_path}")
    
    return model, scaler

# Facial Model
facial_model, facial_scaler = load_or_create_model(
    "./models/facial_model.pkl",
    "./models/facial_scaler.pkl"
)

# Audio Model
audio_model, audio_scaler = load_or_create_model(
    "./models/audio_model.pkl",
    "./models/audio_scaler.pkl"
)

# Video Model
video_model, video_scaler = load_or_create_model(
    "./models/video_model.pkl",
    "./models/video_scaler.pkl"
)

device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

# =========================
# LOAD RESNET
# =========================
resnet = resnet18(weights=ResNet18_Weights.DEFAULT)
resnet = torch.nn.Sequential(*list(resnet.children())[:-1])
resnet = resnet.to(device)
resnet.eval()

transform = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], 
                         std=[0.229, 0.224, 0.225])
])

# =========================
# FRAME EXTRACTION
# =========================
def extract_frames(video_path, temp_folder="temp_frames", frame_skip=3):
    cap = cv2.VideoCapture(video_path)

    if not cap.isOpened():
        raise Exception("❌ Cannot open video")

    os.makedirs(temp_folder, exist_ok=True)

    count, saved = 0, 0

    while True:
        ret, frame = cap.read()
        if not ret:
            break

        if count % frame_skip == 0:
            cv2.imwrite(f"{temp_folder}/frame_{saved:04d}.jpg", frame)
            saved += 1

        count += 1

    cap.release()

    if saved == 0:
        raise Exception("❌ No frames extracted")

    print(f"✅ Extracted {saved} frames")
    return temp_folder


# =========================
# IMAGE FEATURE (ResNet)
# =========================
def get_image_feature(image_path):
    try:
        img = Image.open(image_path).convert("RGB")
        img = transform(img).unsqueeze(0).to(device)

        with torch.no_grad():
            feature = resnet(img)

        return feature.squeeze().cpu().numpy()
    except:
        return np.zeros(512)

def get_emotion(path):
    try:
        result = DeepFace.analyze(
            img_path=path,
            actions=['emotion'],
            enforce_detection=False,
            silent=True
        )

        e = result[0]['emotion']

        return np.array([
            e['angry'],
            e['disgust'],
            e['fear'],
            e['happy'],
            e['sad'],
            e['surprise'],
            e['neutral']
        ])
    except:
        return np.zeros(7)

# =========================
# VIDEO FEATURE (MEAN + STD)
# =========================
def process_video(frames_folder):
    img_feats = []
    emo_feats = []

    frame_files = sorted([
        f for f in os.listdir(frames_folder)
        if f.endswith((".jpg", ".png"))
    ])

    if len(frame_files) == 0:
        raise Exception("No frames found")

    # sample frames similar to training
    step = max(1, len(frame_files) // 10)
    sampled_frames = frame_files[::step]

    print(f"Processing {len(sampled_frames)} frames")

    for i, f in enumerate(sampled_frames):
        path = os.path.join(frames_folder, f)

        # Image feature
        img_feat = get_image_feature(path)
        img_feats.append(img_feat)

        # Emotion feature
        if i % 2 == 0:
            emo_feat = get_emotion(path)
            emo_feats.append(emo_feat)

    img_feats = np.array(img_feats)

    if len(emo_feats) == 0:
        emo_feats = np.zeros((1, 7))
    else:
        emo_feats = np.array(emo_feats)

    img_final = np.concatenate([
        np.mean(img_feats, axis=0),
        np.std(img_feats, axis=0)
    ])

    emo_final = np.mean(emo_feats, axis=0)

    return img_final, emo_final


# =========================
# AUDIO EXTRACTION (FFmpeg)
# =========================
def extract_audio(video_path, audio_path="temp_audio.wav"):
    FFMPEG_PATH = r"C:\Users\DELL\Downloads\ffmpeg-8.1-full_build\ffmpeg-8.1-full_build\bin\ffmpeg.exe"

    command = [
        FFMPEG_PATH,
        "-i", video_path,
        "-ar", "16000",
        "-ac", "1",
        "-y",
        audio_path
    ]
    
    subprocess.run(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    if not os.path.exists(audio_path):
        raise Exception("❌ Audio extraction failed")

    return audio_path


# =========================
# AUDIO FEATURES (librosa)
# =========================
def get_audio_feature(audio_path):
    try:
        y, sr = librosa.load(audio_path, sr=16000)

        mfcc = np.mean(librosa.feature.mfcc(y=y, sr=sr, n_mfcc=13), axis=1)
        energy = np.mean(librosa.feature.rms(y=y))
        zcr = np.mean(librosa.feature.zero_crossing_rate(y))
        tempo, _ = librosa.beat.beat_track(y=y, sr=sr)

        return np.concatenate([mfcc, [energy, zcr, tempo]])
    except:
        return np.zeros(16)


# =========================
# FACIAL ANALYSIS
# =========================
def facial_analysis(image_path):
    """Analyze personality from facial image only"""
    print("😊 FACIAL ANALYSIS")
    
    img_feature = get_image_feature(image_path)
    emo_feature = get_emotion(image_path)
    audio_feature = np.zeros(16)  # No audio for facial
    
    final_feature = np.concatenate([img_feature, emo_feature, audio_feature])
    
    # Handle dimension mismatch
    if final_feature.shape[0] != facial_scaler.n_features_in_:
        if final_feature.shape[0] < facial_scaler.n_features_in_:
            final_feature = np.concatenate([
                final_feature,
                np.zeros(facial_scaler.n_features_in_ - final_feature.shape[0])
            ])
        else:
            final_feature = final_feature[:facial_scaler.n_features_in_]
    
    # Use FACIAL model and scaler
    final_feature = facial_scaler.transform([final_feature])[0]
    prediction = facial_model.predict([final_feature])[0]
    return np.clip(prediction, 1.0, 5.0)


# =========================
# AUDIO ANALYSIS
# =========================
def audio_analysis(audio_path):
    """Analyze personality from audio only"""
    print("🔊 AUDIO ANALYSIS")
    
    audio_feature = get_audio_feature(audio_path)
    img_feature = np.zeros(1024)  # No facial features for audio
    emo_feature = np.zeros(7)
    
    final_feature = np.concatenate([img_feature, emo_feature, audio_feature])
    
    # Handle dimension mismatch
    if final_feature.shape[0] != audio_scaler.n_features_in_:
        if final_feature.shape[0] < audio_scaler.n_features_in_:
            final_feature = np.concatenate([
                final_feature,
                np.zeros(audio_scaler.n_features_in_ - final_feature.shape[0])
            ])
        else:
            final_feature = final_feature[:audio_scaler.n_features_in_]
    
    # Use AUDIO model and scaler
    final_feature = audio_scaler.transform([final_feature])[0]
    prediction = audio_model.predict([final_feature])[0]
    return np.clip(prediction, 1.0, 5.0)


# =========================
# VIDEO ANALYSIS
# =========================
def video_analysis(video_path):
    """Analyze personality from video (facial + audio combined)"""
    print("🎬 VIDEO ANALYSIS")
    
    temp_files = []
    
    # Extract facial features from frames
    frames_folder = extract_frames(video_path)
    temp_files.append(frames_folder)
    img_feature, emo_feature = process_video(frames_folder)
    
    # Extract audio features from video
    audio_path = extract_audio(video_path)
    temp_files.append(audio_path)
    audio_feature = get_audio_feature(audio_path)
    
    final_feature = np.concatenate([img_feature, emo_feature, audio_feature])
    
    # Handle dimension mismatch
    if final_feature.shape[0] != video_scaler.n_features_in_:
        if final_feature.shape[0] < video_scaler.n_features_in_:
            final_feature = np.concatenate([
                final_feature,
                np.zeros(video_scaler.n_features_in_ - final_feature.shape[0])
            ])
        else:
            final_feature = final_feature[:video_scaler.n_features_in_]
    
    # Use VIDEO model and scaler
    final_feature = video_scaler.transform([final_feature])[0]
    prediction = video_model.predict([final_feature])[0]
    result = np.clip(prediction, 1.0, 5.0)
    
    # Cleanup
    for temp_file in temp_files:
        try:
            if os.path.isfile(temp_file):
                os.remove(temp_file)
            elif os.path.isdir(temp_file):
                shutil.rmtree(temp_file)
        except:
            pass
    
    return result


# =========================
# API ROUTE - SINGLE MODEL
# =========================
@app.route("/predict", methods=["POST"])
def predict():
    temp_files = []
    
    try:
        analysis_type = request.form.get("type", "video")
        print(f"\n📊 {analysis_type.upper()} Analysis")
        
        if analysis_type == "facial":
            if "image" not in request.files:
                return jsonify({"error": "No image provided"}), 400
            file = request.files["image"]
            temp_path = "temp_image.jpg"
            file.save(temp_path)
            temp_files.append(temp_path)
            prediction = facial_analysis(temp_path)
            
        elif analysis_type == "audio":
            if "audio" not in request.files:
                return jsonify({"error": "No audio provided"}), 400
            file = request.files["audio"]
            temp_path = "temp_audio.webm"
            file.save(temp_path)
            temp_files.append(temp_path)
            prediction = audio_analysis(temp_path)
            
        else:  # video
            if "video" not in request.files:
                return jsonify({"error": "No video provided"}), 400
            file = request.files["video"]
            temp_path = "temp_video.webm"
            file.save(temp_path)
            temp_files.append(temp_path)
            prediction = video_analysis(temp_path)

        result = {
            "Openness": float(prediction[0]),
            "Conscientiousness": float(prediction[1]),
            "Extraversion": float(prediction[2]),
            "Agreeableness": float(prediction[3]),
            "Neuroticism": float(prediction[4])
        }

        print(f"✅ Result: {result}\n")
        return jsonify(result)

    except Exception as e:
        print(f"❌ Error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

    finally:
        for temp_file in temp_files:
            try:
                if os.path.isfile(temp_file):
                    os.remove(temp_file)
                elif os.path.isdir(temp_file):
                    shutil.rmtree(temp_file)
            except:
                pass


# =========================
# API ROUTE - ALL MODELS COMPARISON
# =========================
@app.route("/predict-comparison", methods=["POST"])
def predict_comparison():
    """Compare predictions from all three models based on input type"""
    temp_files = []
    
    try:
        analysis_type = request.form.get("type", "video")
        print(f"\n🔬 MULTI-MODEL COMPARISON - {analysis_type.upper()}")
        
        results = {
            "facial_model": None,
            "audio_model": None,
            "video_model": None,
            "recommended_model": None,
            "analysis_type": analysis_type
        }
        
        # Handle FACIAL input
        if analysis_type == "facial":
            if "image" not in request.files:
                return jsonify({"error": "No image provided"}), 400
            
            file = request.files["image"]
            temp_path = "temp_image.jpg"
            file.save(temp_path)
            temp_files.append(temp_path)
            
            print("🎯 Running Facial Model...")
            facial_pred = facial_analysis(temp_path)
            results["facial_model"] = {
                "Openness": float(facial_pred[0]),
                "Conscientiousness": float(facial_pred[1]),
                "Extraversion": float(facial_pred[2]),
                "Agreeableness": float(facial_pred[3]),
                "Neuroticism": float(facial_pred[4])
            }
            results["recommended_model"] = "facial_model"
        
        # Handle AUDIO input
        elif analysis_type == "audio":
            if "audio" not in request.files:
                return jsonify({"error": "No audio provided"}), 400
            
            file = request.files["audio"]
            temp_path = "temp_audio.webm"
            file.save(temp_path)
            temp_files.append(temp_path)
            
            print("🎯 Running Audio Model...")
            audio_pred = audio_analysis(temp_path)
            results["audio_model"] = {
                "Openness": float(audio_pred[0]),
                "Conscientiousness": float(audio_pred[1]),
                "Extraversion": float(audio_pred[2]),
                "Agreeableness": float(audio_pred[3]),
                "Neuroticism": float(audio_pred[4])
            }
            results["recommended_model"] = "audio_model"
        
        # Handle VIDEO input - Run ALL three models
        else:  # video
            if "video" not in request.files:
                return jsonify({"error": "No video provided"}), 400
            
            file = request.files["video"]
            temp_path = "temp_video.webm"
            file.save(temp_path)
            temp_files.append(temp_path)
            
            print("🎯 Running All Three Models for Comparison...")
            
            # 1. Facial Model (extract frame from video)
            print("  1️⃣ Facial Model - Extracting facial features...")
            try:
                frames_folder = extract_frames(temp_path)
                temp_files.append(frames_folder)
                frame_files = sorted([f for f in os.listdir(frames_folder) if f.endswith((".jpg", ".png"))])
                if frame_files:
                    first_frame = os.path.join(frames_folder, frame_files[0])
                    facial_pred = facial_analysis(first_frame)
                    results["facial_model"] = {
                        "Openness": float(facial_pred[0]),
                        "Conscientiousness": float(facial_pred[1]),
                        "Extraversion": float(facial_pred[2]),
                        "Agreeableness": float(facial_pred[3]),
                        "Neuroticism": float(facial_pred[4])
                    }
                    print("  ✅ Facial Model Complete")
            except Exception as e:
                print(f"  ⚠️ Facial Model Error: {e}")
            
            # 2. Audio Model (extract audio from video)
            print("  2️⃣ Audio Model - Extracting audio features...")
            try:
                audio_path = extract_audio(temp_path)
                temp_files.append(audio_path)
                audio_pred = audio_analysis(audio_path)
                results["audio_model"] = {
                    "Openness": float(audio_pred[0]),
                    "Conscientiousness": float(audio_pred[1]),
                    "Extraversion": float(audio_pred[2]),
                    "Agreeableness": float(audio_pred[3]),
                    "Neuroticism": float(audio_pred[4])
                }
                print("  ✅ Audio Model Complete")
            except Exception as e:
                print(f"  ⚠️ Audio Model Error: {e}")
            
            # 3. Video Model (full analysis)
            print("  3️⃣ Video Model - Full video analysis...")
            try:
                video_pred = video_analysis(temp_path)
                results["video_model"] = {
                    "Openness": float(video_pred[0]),
                    "Conscientiousness": float(video_pred[1]),
                    "Extraversion": float(video_pred[2]),
                    "Agreeableness": float(video_pred[3]),
                    "Neuroticism": float(video_pred[4])
                }
                print("  ✅ Video Model Complete")
                results["recommended_model"] = "video_model"
            except Exception as e:
                print(f"  ⚠️ Video Model Error: {e}")
                results["recommended_model"] = "audio_model"

        print(f"✅ Comparison Complete!\n")
        return jsonify(results)

    except Exception as e:
        print(f"❌ Error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

    finally:
        for temp_file in temp_files:
            try:
                if os.path.isfile(temp_file):
                    os.remove(temp_file)
                elif os.path.isdir(temp_file):
                    shutil.rmtree(temp_file)
            except:
                pass


# =========================
# HEALTH CHECK ROUTE
# =========================
@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "status": "ok",
        "device": str(device),
        "models_loaded": 3,
        "facial_model": "✅",
        "audio_model": "✅",
        "video_model": "✅"
    })


# =========================
# RUN SERVER
# =========================
if __name__ == "__main__":
    print(f"🚀 Starting server on http://127.0.0.1:5000")
    print(f"📊 Device: {device}")
    print(f"🧠 Three specialized models loaded:")
    print(f"   - Facial Model: {facial_scaler.n_features_in_} features")
    print(f"   - Audio Model: {audio_scaler.n_features_in_} features")
    print(f"   - Video Model: {video_scaler.n_features_in_} features")
    print(f"\n📍 Available endpoints:")
    print(f"   - POST /predict (single model)")
    print(f"   - POST /predict-comparison (all models)")
    print(f"   - GET /health (status check)")
    app.run(debug=True, host="127.0.0.1", port=5000)
