import React, { useState, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";

function UploadPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const videoRef = useRef(null);
  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);

  const type = location.state?.type || "Video";
  const analysisType = location.state?.analysisType || "video";

  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [uploadMode, setUploadMode] = useState("upload"); // "upload" or "record"
  const [compareModels, setCompareModels] = useState(false); // New: toggle model comparison

  // Handle file upload
  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (!selectedFile) return;
    setFile(selectedFile);
    setPreview(URL.createObjectURL(selectedFile));
  };

  // Handle live recording
  const handleStartRecording = async () => {
    try {
      let constraints = {};

      if (analysisType === "facial") {
        // Facial: video only (no audio) - for taking pictures
        constraints = {
          video: { width: 720, height: 480 },
        };
      } else if (analysisType === "audio") {
        // Audio: audio only
        constraints = { audio: true };
      } else {
        // Video: both video and audio
        constraints = {
          video: { width: 720, height: 480 },
          audio: true,
        };
      }

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      // Show video preview for facial and video modes
      if (videoRef.current && analysisType !== "audio") {
        videoRef.current.srcObject = stream;
      }

      const mediaRecorder = new MediaRecorder(stream);
      const chunks = [];

      mediaRecorder.ondataavailable = (e) => chunks.push(e.data);
      mediaRecorder.onstop = () => {
        let mimeType = "video/webm";
        if (analysisType === "audio") {
          mimeType = "audio/webm";
        }

        const blob = new Blob(chunks, { type: mimeType });
        setFile(blob);
        setPreview(URL.createObjectURL(blob));
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setRecording(true);
      mediaRecorderRef.current = mediaRecorder;
    } catch (err) {
      console.error("Error accessing media:", err);
      alert("Unable to access camera/microphone. Please check permissions.");
    }
  };

  // Stop recording
  const handleStopRecording = () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  // Upload and analyze
  const handleUpload = async () => {
    if (!file) {
      alert(`Please select or record ${type.toLowerCase()}`);
      return;
    }

    try {
      setLoading(true);
      const start = Date.now();

      const formData = new FormData();

      // Send file based on analysis type
      if (analysisType === "facial") {
        formData.append("image", file);
      } else if (analysisType === "audio") {
        formData.append("audio", file);
      } else {
        formData.append("video", file);
      }

      formData.append("type", analysisType);

      console.log("📤 Uploading...");
      console.log(`  File: ${file.name || "recording.webm"}`);
      console.log(`  Type: ${analysisType}`);
      console.log(`  Size: ${(file.size / 1024 / 1024).toFixed(2)} MB`);
      console.log(`  Compare Models: ${compareModels}`);

      // Choose endpoint based on comparison toggle
      const endpoint = compareModels ? "/predict-comparison" : "/predict";
      
      const res = await fetch(`http://127.0.0.1:5000${endpoint}`, {
        method: "POST",
        body: formData,
      });

      console.log(`Status: ${res.status}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      const end = Date.now();
      console.log("✅ Success!", data);

      let resultState = {
        processingTime: (end - start) / 1000,
        type,
        analysisType,
      };

      // Handle both single model and comparison responses
      if (compareModels && data.facial_model) {
        // Comparison response - use recommended model for main display
        const recommendedModel = data.recommended_model;
        let mainScores;

        if (recommendedModel === "facial_model") {
          mainScores = data.facial_model;
        } else if (recommendedModel === "audio_model") {
          mainScores = data.audio_model;
        } else {
          mainScores = data.video_model;
        }

        resultState.scores = {
          Openness: mainScores.Openness,
          Conscientiousness: mainScores.Conscientiousness,
          Extraversion: mainScores.Extraversion,
          Agreeableness: mainScores.Agreeableness,
          Neuroticism: mainScores.Neuroticism,
        };

        // Include full comparison data
        resultState.modelComparison = data;
      } else {
        // Single model response
        resultState.scores = {
          Openness: data.Openness,
          Conscientiousness: data.Conscientiousness,
          Extraversion: data.Extraversion,
          Agreeableness: data.Agreeableness,
          Neuroticism: data.Neuroticism,
        };
      }

      navigate("/result", { state: resultState });
    } catch (err) {
      console.error("❌ Error:", err);
      alert(`Failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Get appropriate file accept types
  const getAcceptType = () => {
    if (analysisType === "facial") {
      return "image/*";
    } else if (analysisType === "audio") {
      return "audio/*";
    } else {
      return "video/*";
    }
  };

  // Get file input label
  const getFileLabel = () => {
    if (analysisType === "facial") {
      return "Image";
    } else if (analysisType === "audio") {
      return "Audio";
    } else {
      return "Video";
    }
  };

  // Get emoji for file type
  const getFileEmoji = () => {
    if (analysisType === "facial") {
      return "📸";
    } else if (analysisType === "audio") {
      return "🔊";
    } else {
      return "🎥";
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-900 p-6 pt-20">
      <div className="bg-gray-800 shadow-2xl rounded-2xl p-8 w-full max-w-2xl text-gray-100 border border-gray-700">
        <h2 className="text-2xl font-bold text-center mb-2">{type} Analysis</h2>
        <p className="text-center text-gray-400 text-sm mb-8">
          {analysisType === "facial"
            ? "Upload a photo or take a picture for facial analysis"
            : analysisType === "audio"
            ? "Upload an audio file or record yourself speaking"
            : "Upload a video or record yourself for combined facial + audio analysis"}
        </p>

        {/* Mode Selection - Upload vs Record */}
        <div className="flex gap-4 mb-8">
          <button
            onClick={() => setUploadMode("upload")}
            className={`flex-1 flex items-center justify-center gap-2 p-3 rounded-lg font-semibold transition border-2 ${
              uploadMode === "upload"
                ? "bg-blue-600 border-blue-500"
                : "bg-gray-700 border-gray-600 hover:bg-gray-600"
            }`}
          >
            📁 Upload File
          </button>
          <button
            onClick={() => setUploadMode("record")}
            className={`flex-1 flex items-center justify-center gap-2 p-3 rounded-lg font-semibold transition border-2 ${
              uploadMode === "record"
                ? "bg-blue-600 border-blue-500"
                : "bg-gray-700 border-gray-600 hover:bg-gray-600"
            }`}
          >
            🎤 Record Live
          </button>
        </div>

        {/* Model Comparison Toggle - Only for Video Mode */}
        {analysisType === "video" && (
          <div className="mb-6 p-4 bg-gray-700/50 rounded-lg border border-purple-500/30">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={compareModels}
                onChange={(e) => setCompareModels(e.target.checked)}
                className="w-5 h-5 rounded"
              />
              <span className="text-sm font-semibold">
                🔬 Compare All 3 Models
                <span className="text-xs text-gray-400 block mt-1">
                  Get predictions from Facial, Audio, and Video models
                </span>
              </span>
            </label>
          </div>
        )}

        {/* Upload Section */}
        {uploadMode === "upload" && (
          <label className="block border-2 border-dashed border-gray-500 rounded-lg p-8 text-center cursor-pointer hover:border-blue-400 hover:bg-gray-700 transition mb-6">
            <input
              type="file"
              accept={getAcceptType()}
              onChange={handleFileChange}
              className="hidden"
              disabled={loading}
            />
            <div className="text-4xl mb-2">{getFileEmoji()}</div>
            <p className="text-gray-300 font-semibold">Click to upload {getFileLabel()}</p>
            <p className="text-gray-500 text-sm mt-1">or drag and drop</p>
          </label>
        )}

        {/* Recording Section */}
        {uploadMode === "record" && (
          <div className="mb-6 p-4 bg-gray-700 rounded-lg">
            <p className="text-sm text-gray-300 mb-3 font-semibold">Recording:</p>

            {/* Video Preview for Video/Facial */}
            {(analysisType === "video" || analysisType === "facial") && recording && (
              <video
                ref={videoRef}
                autoPlay
                muted
                className="w-full rounded-lg mb-3 bg-black border border-gray-600"
                style={{ maxHeight: "250px" }}
              />
            )}

            {/* Recording Controls */}
            {!recording ? (
              <button
                onClick={handleStartRecording}
                disabled={loading || file}
                className="w-full bg-red-600 hover:bg-red-700 disabled:bg-gray-600 py-3 rounded-lg font-semibold transition flex items-center justify-center gap-2"
              >
                🎤 Start Recording
              </button>
            ) : (
              <button
                onClick={handleStopRecording}
                disabled={loading}
                className="w-full bg-red-700 hover:bg-red-800 py-3 rounded-lg font-semibold transition animate-pulse flex items-center justify-center gap-2"
              >
                ⏹️ Stop Recording
              </button>
            )}
          </div>
        )}

        {/* Preview Section */}
        {preview && (
          <div className="mb-6 p-4 bg-gray-700 rounded-lg">
            <p className="text-sm text-gray-300 mb-2 font-semibold">Preview:</p>
            {analysisType === "facial" ? (
              <img
                src={preview}
                alt="Preview"
                className="w-full rounded-lg border border-gray-600"
                style={{ maxHeight: "300px", objectFit: "cover" }}
              />
            ) : analysisType === "audio" ? (
              <audio src={preview} controls className="w-full rounded-lg border border-gray-600" />
            ) : (
              <video
                src={preview}
                controls
                className="w-full rounded-lg bg-black border border-gray-600"
                style={{ maxHeight: "300px" }}
              />
            )}
            {file && (
              <p className="text-xs text-gray-400 mt-2">
                File: {file.name || "recording.webm"} • Size: {(file.size / 1024).toFixed(2)} KB
              </p>
            )}
          </div>
        )}

        {/* Submit Button */}
        <button
          onClick={handleUpload}
          disabled={loading || !file || recording}
          className="w-full bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600 disabled:from-gray-600 disabled:to-gray-600 py-3 rounded-lg font-semibold shadow-lg disabled:opacity-50 transition flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <span className="animate-spin">⏳</span> Analyzing...
            </>
          ) : (
            <>
              ✨ {compareModels ? "Compare Models" : "Start Analysis"}
            </>
          )}
        </button>

        {/* Back Button */}
        <button
          onClick={() => navigate("/select")}
          disabled={loading}
          className="w-full mt-3 bg-gray-700 hover:bg-gray-600 disabled:bg-gray-700 py-2 rounded-lg font-semibold transition"
        >
          ← Back
        </button>

        {/* Debug Info */}
        {file && (
          <div className="mt-4 p-3 bg-gray-700 rounded text-xs text-gray-400">
            <p>✓ Ready: {analysisType.toUpperCase()}</p>
            <p>✓ Size: {(file.size / 1024 / 1024).toFixed(2)} MB</p>
            {compareModels && <p>✓ Model Comparison: ENABLED</p>}
          </div>
        )}
      </div>
    </div>
  );
}

export default UploadPage;
