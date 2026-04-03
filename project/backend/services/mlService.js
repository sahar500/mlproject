const axios = require("axios");

const ML_API = process.env.ML_API;

exports.predictStress = async (features) => {
  const response = await axios.post(`${ML_API}/predict/stress`, {
    features
  });

  return response.data;
};

exports.predictSentiment = async (text) => {
  const response = await axios.post(`${ML_API}/predict/sentiment`, {
    text
  });

  return response.data;
};

exports.predictVoiceFromFile = async (audioFilePath) => {
  const response = await axios.post(`${ML_API}/predict/voice-file`, {
    audio_file_path: audioFilePath
  });

  return response.data;
};