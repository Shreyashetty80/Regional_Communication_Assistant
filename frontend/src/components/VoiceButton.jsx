
import React, { useRef, useState } from "react";

const API_URL = "http://127.0.0.1:8000";

function VoiceButton({
  userId,
  language,
  onVoiceResult,
  onVoiceStateChange,
  disabled = false,
}) {
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recognitionRef = useRef(null);

  // Audio playback controls
  const audioRef = useRef(null);
  const audioUrlRef = useRef(null);
  const playbackCleanupRef = useRef(null);

  // Prevent an interrupted request from starting old audio later.
  const operationIdRef = useRef(0);

  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const updateVoiceState = (state) => {
    onVoiceStateChange?.(state);
  };

  // ============================================================
  // PLAY AUDIO - COMMON FUNCTION FOR ALL LANGUAGES
  // ============================================================

  const playAudio = async (audioSource, requestId, isObjectUrl = false) => {
    if (requestId !== operationIdRef.current) return;

    // Stop any previous audio before starting another.
    stopCurrentAudio();

    const audio = new Audio(audioSource);
    audioRef.current = audio;

    if (isObjectUrl) {
      audioUrlRef.current = audioSource;
    }

    setSpeaking(true);

    await new Promise((resolve) => {
      let finished = false;

      const finish = () => {
        if (finished) return;
        finished = true;

        audio.onended = null;
        audio.onerror = null;

        if (audioRef.current === audio) {
          audioRef.current = null;
        }

        if (audioUrlRef.current === audioSource) {
          URL.revokeObjectURL(audioSource);
          audioUrlRef.current = null;
        }

        if (playbackCleanupRef.current === finish) {
          playbackCleanupRef.current = null;
        }

        setSpeaking(false);
        resolve();
      };

      playbackCleanupRef.current = finish;

      audio.onended = finish;

      audio.onerror = () => {
        console.error("Audio playback failed.");
        finish();
      };

      audio.play().catch((error) => {
        console.error("Audio playback error:", error);
        finish();
      });
    });
  };

  // ============================================================
  // STOP CURRENT AUDIO
  // ============================================================

  const stopCurrentAudio = () => {
    const audio = audioRef.current;

    if (audio) {
      audio.pause();
      audio.currentTime = 0;
      audio.removeAttribute("src");
      audio.load();
      audioRef.current = null;
    }

    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }

    const finish = playbackCleanupRef.current;

    if (finish) {
      finish();
    }

    setSpeaking(false);
  };

  // ============================================================
  // STOP SPEAKING BUTTON
  // ============================================================

  const stopSpeaking = () => {
    // Invalidate any previous voice operation.
    operationIdRef.current += 1;

    stopCurrentAudio();

    setProcessing(false);
    setRecording(false);

    updateVoiceState("idle");

    // Stop recognition if it is still active.
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch (error) {
        console.log("Recognition already stopped.");
      }

      recognitionRef.current = null;
    }
  };

  // ============================================================
  // TULU TEXT-TO-SPEECH
  // ============================================================

  const playTuluResponse = async (text, requestId) => {
    const response = await fetch(`${API_URL}/text-to-speech/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        user_id: userId,
        text,
        language: "tcy",
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Tulu TTS failed: ${errorText}`);
    }

    const audioBlob = await response.blob();

    // Do not play if the user has already stopped this operation.
    if (requestId !== operationIdRef.current) return;

    const audioUrl = URL.createObjectURL(audioBlob);

    await playAudio(audioUrl, requestId, true);
  };

  // ============================================================
  // TULU SPEECH RECOGNITION
  // ============================================================

  const startTuluRecognition = () => {
    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert("Tulu voice recognition requires Google Chrome.");
      updateVoiceState("idle");
      return;
    }

    const requestId = ++operationIdRef.current;

    const recognition = new SpeechRecognition();

    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setRecording(true);
      setProcessing(false);
      updateVoiceState("recording");
    };

    recognition.onresult = async (event) => {
      const transcript = event.results[0][0].transcript;

      if (!transcript.trim()) {
        setRecording(false);
        setProcessing(false);
        updateVoiceState("idle");
        alert("Could not understand the voice.");
        return;
      }

      setRecording(false);
      setProcessing(true);
      updateVoiceState("processing");

      try {
        const response = await fetch(`${API_URL}/chat`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            user_id: userId,
            message: transcript,
            language: "tcy",
          }),
        });

        if (requestId !== operationIdRef.current) return;

        if (!response.ok) {
          throw new Error("Chat API request failed.");
        }

        const data = await response.json();

        if (requestId !== operationIdRef.current) return;

        if (!data.response) {
          throw new Error("No response received from assistant.");
        }

        onVoiceResult({
          success: true,
          user_id: userId,
          user_query_text: transcript,
          response_text: data.response,
          intent: data.intent,
          previous_context: data.previous_context,
          audio_url: null,
        });

        await playTuluResponse(data.response, requestId);

      } catch (error) {
        if (requestId === operationIdRef.current) {
          console.error("Tulu voice error:", error);
          alert("Unable to process Tulu voice. Please try again.");
        }
      } finally {
        if (requestId === operationIdRef.current) {
          setProcessing(false);
          updateVoiceState("idle");
        }
      }
    };

    recognition.onerror = (event) => {
      if (requestId !== operationIdRef.current) return;

      console.error("Tulu recognition error:", event.error);

      setRecording(false);
      setProcessing(false);
      updateVoiceState("idle");

      if (event.error === "not-allowed") {
        alert("Microphone permission was denied.");
      } else if (event.error !== "aborted") {
        alert("Could not recognize the voice. Please try again.");
      }
    };

    recognition.onend = () => {
      setRecording(false);
    };

    try {
      recognition.start();
    } catch (error) {
      console.error("Recognition start error:", error);
      setRecording(false);
      setProcessing(false);
      updateVoiceState("idle");
    }
  };

  // ============================================================
  // START RECORDING
  // ============================================================

  const startRecording = async () => {
    if (disabled || processing || recording || speaking) return;

    if (language === "tcy") {
      startTuluRecognition();
      return;
    }

    const requestId = ++operationIdRef.current;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });

      if (requestId !== operationIdRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      audioChunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());

        if (requestId !== operationIdRef.current) return;

        const audioBlob = new Blob(audioChunksRef.current, {
          type: "audio/webm",
        });

        await processVoice(audioBlob, requestId);
      };

      recorder.start();

      setRecording(true);
      updateVoiceState("recording");

    } catch (error) {
      if (requestId === operationIdRef.current) {
        console.error("Microphone error:", error);
        updateVoiceState("idle");
        alert("Microphone access was denied or is not available.");
      }
    }
  };

  // ============================================================
  // STOP RECORDING
  // ============================================================

  const stopRecording = () => {
    if (language === "tcy" && recognitionRef.current) {
      recognitionRef.current.stop();

      setRecording(false);
      setProcessing(true);
      updateVoiceState("processing");
      return;
    }

    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();

      setRecording(false);
      setProcessing(true);
      updateVoiceState("processing");
    }
  };

  // ============================================================
  // ENGLISH AND KANNADA VOICE PROCESSING
  // ============================================================

  const processVoice = async (audioBlob, requestId) => {
    try {
      const formData = new FormData();

      formData.append("user_id", userId);
      formData.append("language", `${language}-IN`);
      formData.append("file", audioBlob, "voice.webm");

      const response = await fetch(`${API_URL}/process-voice/`, {
        method: "POST",
        body: formData,
      });

      if (requestId !== operationIdRef.current) return;

      if (!response.ok) {
        throw new Error("Voice API request failed.");
      }

      const data = await response.json();

      if (requestId !== operationIdRef.current) return;

      if (!data.success) {
        throw new Error(data.message || "Speech processing failed.");
      }

      onVoiceResult(data);

      if (data.audio_url) {
        await playAudio(
          `${API_URL}${data.audio_url}`,
          requestId
        );
      }

    } catch (error) {
      if (requestId === operationIdRef.current) {
        console.error("Voice processing error:", error);
        alert("Unable to process voice input. Please try again.");
      }
    } finally {
      if (requestId === operationIdRef.current) {
        setProcessing(false);
        updateVoiceState("idle");
      }
    }
  };

  // ============================================================
  // BUTTON HANDLER
  // ============================================================

  const handleClick = () => {
    if (recording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: "8px",
      }}
    >
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled || processing || speaking}
        style={{
          padding: "12px 18px",
          borderRadius: "10px",
          border: "1px solid #414760",
          background: recording ? "#b42335" : "#20243a",
          color: "#ffffff",
          fontWeight: 600,
          cursor:
            disabled || processing || speaking
              ? "not-allowed"
              : "pointer",
          opacity:
            disabled || processing || speaking ? 0.6 : 1,
        }}
      >
        {recording
          ? "⏹ Stop Recording"
          : processing
          ? "⏳ Processing..."
          : "🎤 Voice"}
      </button>

      {speaking && (
        <button
          type="button"
          onClick={stopSpeaking}
          style={{
            padding: "12px 18px",
            borderRadius: "10px",
            border: "1px solid #ef4444",
            background: "#b42335",
            color: "#ffffff",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          ⏹ Stop Speaking
        </button>
      )}
    </div>
  );
}

export default VoiceButton;
