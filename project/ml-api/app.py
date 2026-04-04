from flask import Flask, request, jsonify
import os
import numpy as np
import librosa
import joblib
import re

app = Flask(__name__)

POSITIVE_WORDS = {
    "good", "great", "happy", "relieved", "calm", "excited", "productive",
    "focused", "grateful", "confident", "motivated", "proud", "relaxed",
    "fine", "okay", "love", "awesome", "wonderful", "excellent", "positive"
}

NEGATIVE_WORDS = {
    "bad", "sad", "stressed", "anxious", "worried", "tired", "exhausted",
    "angry", "upset", "depressed", "overwhelmed", "terrible", "awful",
    "frustrated", "nervous", "miserable", "hopeless", "panic", "pressure",
    "burnout", "negative"
}

# -----------------------------
# Load ML Models
# -----------------------------
stress_model = joblib.load("models/stress_model_dataset1.pkl")
survey_model = joblib.load("models/survey_model_dataset1.pkl")
voice_model = joblib.load("models/voice_model_dataset1.pkl")


def extract_mfcc(audio_file_path):
    audio, sr = librosa.load(audio_file_path, duration=3, offset=0.5)
    mfcc = librosa.feature.mfcc(y=audio, sr=sr, n_mfcc=40)
    return np.mean(mfcc.T, axis=0)


def build_voice_response(audio_file_path):
    audio, sr = librosa.load(audio_file_path, duration=3, offset=0.5)
    mfcc = librosa.feature.mfcc(y=audio, sr=sr, n_mfcc=40)
    mfcc_features = np.mean(mfcc.T, axis=0)
    features = mfcc_features.reshape(1, -1)

    try:
        probabilities = voice_model.predict_proba(features)[0]
        stress_probability = float(probabilities[1]) if len(probabilities) > 1 else float(probabilities[0])
    except Exception:
        prediction = voice_model.predict(features)[0]
        stress_probability = float(prediction)

    voice_score = int(max(0, min(100, round(stress_probability * 100))))

    if voice_score < 34:
        voice_label = "Low"
    elif voice_score < 67:
        voice_label = "Moderate"
    else:
        voice_label = "High"

    return {
        "voice_prediction": int(1 if voice_score >= 50 else 0),
        "voice_score": voice_score,
        "voice_label": voice_label,
        "mfcc_features": mfcc_features.tolist(),
        "duration_seconds": round(len(audio) / sr, 2)
    }


# -----------------------------
# Home Route
# -----------------------------
@app.route("/", methods=["GET"])
def home():
    return jsonify({
        "message": "AI Health & Wellness ML API is running"
    })


# -----------------------------
# Stress Prediction
# -----------------------------
@app.route("/predict/stress", methods=["POST"])
def predict_stress():
    try:
        data = request.json["features"]
        features = np.array(data).reshape(1, -1)

        expected_features = getattr(stress_model, "n_features_in_", None)
        if expected_features is not None and features.shape[1] != expected_features:
            return jsonify({
                "error": f"Stress model expects {expected_features} features, received {features.shape[1]}"
            }), 400

        prediction = stress_model.predict(features)

        return jsonify({
            "stress_prediction": int(prediction[0])
        })

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# -----------------------------
# Survey Prediction
# -----------------------------
@app.route("/predict/survey", methods=["POST"])
def predict_survey():
    try:
        data = request.json["features"]
        features = np.array(data).reshape(1, -1)

        prediction = survey_model.predict(features)

        return jsonify({
            "survey_prediction": int(prediction[0])
        })

    except Exception as e:
        return jsonify({"error": str(e)}), 500


def analyze_text_sentiment(text):
    tokens = re.findall(r"[a-z']+", text.lower())

    if not tokens:
        return "Neutral", 0.0, 0.0

    positive_count = sum(1 for token in tokens if token in POSITIVE_WORDS)
    negative_count = sum(1 for token in tokens if token in NEGATIVE_WORDS)
    matched_count = positive_count + negative_count

    if matched_count == 0:
        return "Neutral", 0.0, 0.0

    compound_score = (positive_count - negative_count) / matched_count

    if compound_score > 0.05:
        sentiment = "Positive"
    elif compound_score < -0.05:
        sentiment = "Negative"
    else:
        sentiment = "Neutral"

    confidence_score = round(abs(compound_score), 4)
    return sentiment, confidence_score, round(compound_score, 4)


# -----------------------------
# Text Sentiment Prediction
# -----------------------------
@app.route("/predict/sentiment", methods=["POST"])
def predict_sentiment():
    try:
        text = request.json.get("text", "")

        if not text.strip():
            return jsonify({"error": "Text is required"}), 400

        sentiment, confidence_score, compound = analyze_text_sentiment(text)

        return jsonify({
            "sentiment": sentiment,
            "confidence_score": confidence_score,
            "compound_score": compound,
            "model_used": "lexicon_sentiment"
        })

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# -----------------------------
# Voice Emotion Prediction
# -----------------------------
@app.route("/predict/voice", methods=["POST"])
def predict_voice():
    try:
        data = request.json["features"]
        features = np.array(data).reshape(1, -1)

        prediction = voice_model.predict(features)

        return jsonify({
            "voice_prediction": int(prediction[0])
        })

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# -----------------------------
# Voice Prediction From Audio File
# -----------------------------
@app.route("/predict/voice-file", methods=["POST"])
def predict_voice_file():
    try:
        audio_file_path = request.json["audio_file_path"]

        if not audio_file_path or not os.path.exists(audio_file_path):
            return jsonify({"error": "Audio file not found"}), 400

        result = build_voice_response(audio_file_path)
        return jsonify(result)

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# -----------------------------
# Run Server
# -----------------------------
if __name__ == "__main__":
    app.run(debug=True, port=5001)