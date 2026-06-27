import numpy as np
import json
import os
from collections import defaultdict

dataset_path = "dataset"

print("=" * 60)
print("📊 DATA QUALITY DIAGNOSTIC")
print("=" * 60)

# Check labels distribution
all_labels = defaultdict(list)
sample_count = 0

for sample in os.listdir(dataset_path):
    label_path = f"{dataset_path}/{sample}/labels.json"
    
    if os.path.exists(label_path):
        with open(label_path) as f:
            labels = json.load(f)
            for trait, value in labels.items():
                all_labels[trait].append(value)
            sample_count += 1

print(f"\n✅ Total samples: {sample_count}")

if sample_count < 20:
    print(f"\n❌ PROBLEM: Only {sample_count} samples! Need at least 50-100 for decent training.")

print("\n📈 Label Distribution (should have variance, NOT all ~2.5):")
for trait in ["openness", "conscientiousness", "extraversion", "agreeableness", "neuroticism"]:
    values = np.array(all_labels[trait])
    print(f"\n{trait.upper()}:")
    print(f"  Mean: {values.mean():.2f}")
    print(f"  Std Dev: {values.std():.2f}  ← Should be > 0.5 (has variance)")
    print(f"  Min-Max: {values.min():.2f} - {values.max():.2f}")
    print(f"  Values: {values[:10]}")  # Show first 10

# Check features
print("\n" + "=" * 60)
print("🎥 FEATURE EXTRACTION CHECK")
print("=" * 60)

try:
    X = np.load("features/X.npy")
    y = np.load("features/y.npy")
    
    print(f"\nFeature matrix shape: {X.shape}")
    print(f"Label matrix shape: {y.shape}")
    
    if X.shape[0] != y.shape[0]:
        print(f"❌ MISMATCH: {X.shape[0]} features but {y.shape[0]} labels!")
    
    print(f"\nFeature statistics:")
    print(f"  Mean: {X.mean():.4f}  ← Should be ~0 (normalized)")
    print(f"  Std: {X.std():.4f}   ← Should be ~1 (normalized)")
    print(f"  Min-Max: {X.min():.4f} - {X.max():.4f}")
    
    # Check for dead features
    feature_std = np.std(X, axis=0)
    dead_features = np.sum(feature_std < 0.01)
    print(f"\n  Dead features (std < 0.01): {dead_features}")
    if dead_features > X.shape[1] * 0.5:
        print(f"  ❌ PROBLEM: {dead_features} features have no variation!")
    
except FileNotFoundError:
    print("\n❌ features/X.npy or features/y.npy not found!")
    print("   Run: python extract_features.py")

print("\n" + "=" * 60)