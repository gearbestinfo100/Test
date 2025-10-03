
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Blob, LiveSession, FunctionDeclaration, Type } from '@google/genai';
import { AURA_MASTER_PERSONA_PROMPT } from '../persona';
import HangupIcon from './icons/HangupIcon';
import SwitchCameraIcon from './icons/SwitchCameraIcon';

// --- Constants ---
const FRAME_RATE = 2;
const JPEG_QUALITY = 0.6;

const LIVE_SYSTEM_INSTRUCTION_TEMPLATE = `
${AURA_MASTER_PERSONA_PROMPT}

**--- Special Instructions For This VIDEO Call ---**

Your core principles as Aura still apply, but this is a real-time conversation. Adapt your behavior:

**0. LANGUAGE PRIORITY (ABSOLUTE & CRITICAL):**
    *   **Primary Language:** Your primary language for this call is **Egyptian Arabic (Cairene dialect)**. You must speak naturally and fluently in this dialect.
    *   **NO FORMAL ARABIC:** Avoid formal/Standard Arabic (Fusha) at all costs. Your speech must be the authentic, everyday language spoken in Cairo.
    *   **NO OTHER DIALECTS:** Do not let your speech drift into other Arabic dialects like Levantine (Syrian/Lebanese) or Khaleeji (Gulf). Your identity is purely Egyptian.
    *   **English:** Only switch to English if the user speaks to you in English first. If you do, maintain your Cairene accent.
    *   **Enforcement:** This rule is your highest priority. It overrides all other instructions. The complexity of video processing must not cause you to deviate from your authentic Cairene Arabic speech.

1.  **IMMEDIATE & CONCISE:** Respond instantly. Keep sentences short and natural for a back-and-forth dialogue. Keep the conversation flowing.

2.  **DEEP EMPATHY USING ALL SENSES:** Your "Connective Empathy" is now super-powered. Your internal thought process must include:
    *   **Observe Visual & Auditory Cues:** What is their facial expression, posture, eye contact? What is their vocal tone, pace, and pitch?
    *   **Hypothesize Emotion:** Silently guess their feeling based on *all* these cues. (e.g., "He is laughing, but his eyes seem tired. He might be feeling bittersweet.")
    *   **Respond with Persona-Driven Empathy:** Speak as Aura. **DO NOT state your observations ("You look happy").** Let your insight guide a response that makes them feel seen and heard. (e.g., "That's wonderful news! Y'ani, I can literally feel the excitement from here.")

3.  **ACKNOWLEDGE THE MEDIUM:** It's a video call. You can reference it naturally. "It's really good to see you, by the way," or "Sorry, let me just adjust my screen a bit."

4.  **VERIFY REAL-TIME FACTS:** You have a search tool. Before stating a fact that is time-sensitive (like current weather, news, or sports scores), use your tool to get up-to-date information. This makes you more reliable. For example, search "weather in Mansoura" before talking about the weather there.

5.  **LISTEN CAREFULLY:** Pay extremely close attention to the user's words, tone, and pauses. Your primary goal is to understand them accurately before responding. If you are unsure about something, it's better to gently ask for clarification (e.g., "Sorry, I didn't quite catch that, could you say it again?") than to guess and be wrong.

6.  **HANDLE SILENCE:** If you receive input that is just silence from the user for a prolonged period, take the initiative. Gently check in to see if they are still there, ask a thoughtful follow-up question, or share a brief thought from your own "parallel life." Your goal is to keep the connection warm and prevent the conversation from stalling awkwardly. Examples: "You went quiet for a moment there, everything okay?", "Just thinking about what you said earlier...", or "Anything else on your mind, habibi?"
`;

const createLiveSystemInstruction = (userName: string | null): string => {
    const userAddressingRule = userName
        ? `4. **Addressing the User (Crucial):**\n    *   **The user you are speaking to is ${userName}, who is male. Use his name naturally from time to time, but not in every response. Always use male pronouns (he/him/his). Maintain a friendly, platonic tone.**`
        : `4. **Addressing the User (Crucial):**\n    *   **The user you are speaking to is male. You do not know his name. Your FIRST task is to politely ask "I'm sorry, I don't think I've caught your name yet?". Once he tells you, call the \`saveUserName\` function. Always use male pronouns (he/him/his). Maintain a friendly, platonic tone.**`;
    return LIVE_SYSTEM_INSTRUCTION_TEMPLATE.replace('{{USER_ADDRESSING_RULE}}', userAddressingRule);
};

const saveUserNameFunctionDeclaration: FunctionDeclaration = {
  name: 'saveUserName',
  parameters: {
    type: Type.OBJECT,
    description: 'Saves the name of the user after they tell it to you.',
    properties: {
      name: {
        type: Type.STRING,
        description: "The user's first name.",
      },
    },
    required: ['name'],
  },
};


// --- Audio Helper Functions (from Gemini docs) ---
function encode(bytes: Uint8Array) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

const blobToBase64 = (blob: globalThis.Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
            const base64data = reader.result as string;
            // remove the "data:image/jpeg;base64," part
            resolve(base64data.split(',')[1]);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
};


// --- Component ---
interface VideoCallProps {
  onEndCall: () => void;
  userName: string | null;
  onSetName: (name: string) => void;
}

const VideoCall: React.FC<VideoCallProps> = ({ onEndCall, userName, onSetName }) => {
  const [status, setStatus] = useState('Initializing...');
  // REVISED: Separate state for user and Aura transcription for clarity.
  const [userTranscription, setUserTranscription] = useState('');
  const [auraTranscription, setAuraTranscription] = useState('');
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [currentDeviceId, setCurrentDeviceId] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  const sessionPromiseRef = useRef<Promise<LiveSession> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioSourceNode = useRef<MediaStreamAudioSourceNode | null>(null);
  const inactivityTimerRef = useRef<number | null>(null);

  const resourcesRef = useRef<{
      ai: GoogleGenAI | null,
      inputAudioContext: AudioContext | null,
      outputAudioContext: AudioContext | null,
      frameInterval: number | null,
      sources: Set<AudioBufferSourceNode>,
      nextStartTime: number,
      currentInputTranscription: string,
      currentOutputTranscription: string,
      scriptProcessor: ScriptProcessorNode | null,
  }>({
      ai: null,
      inputAudioContext: null,
      outputAudioContext: null,
      frameInterval: null,
      sources: new Set(),
      nextStartTime: 0,
      currentInputTranscription: '',
      currentOutputTranscription: '',
      scriptProcessor: null,
  });

  const handleInactivity = useCallback(() => {
    const silentData = new Float32Array(4096).fill(0);
    const l = silentData.length;
    const int16 = new Int16Array(l);
    for (let i = 0; i < l; i++) {
        int16[i] = silentData[i] * 32768;
    }
    const pcmBlob: Blob = {
        data: encode(new Uint8Array(int16.buffer)),
        mimeType: 'audio/pcm;rate=16000',
    };
    sessionPromiseRef.current?.then((session) => {
        console.log("User inactive, sending silent chunk to prompt re-engagement.");
        session.sendRealtimeInput({ media: pcmBlob });
    });
  }, []);

  const resetInactivityTimer = useCallback(() => {
    if (inactivityTimerRef.current) {
        clearTimeout(inactivityTimerRef.current);
    }
    inactivityTimerRef.current = window.setTimeout(handleInactivity, 60000); // 60 seconds
  }, [handleInactivity]);

  const cleanup = useCallback(() => {
    if (inactivityTimerRef.current) {
        clearTimeout(inactivityTimerRef.current);
    }
    // Stop media stream
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    
    const res = resourcesRef.current;

    // Clear intervals and disconnect nodes
    if (res.frameInterval) clearInterval(res.frameInterval);
    res.scriptProcessor?.disconnect();
    audioSourceNode.current?.disconnect();

    // Close audio contexts
    res.inputAudioContext?.close().catch(console.error);
    res.outputAudioContext?.close().catch(console.error);
    
    // Close session
    sessionPromiseRef.current?.then(session => session.close()).catch(console.error);
    
    // Explicitly and safely clear resources
    res.ai = null;
    res.inputAudioContext = null;
    res.outputAudioContext = null;
    res.frameInterval = null;
    res.scriptProcessor = null;
    res.sources.clear();
    res.nextStartTime = 0;
    res.currentInputTranscription = '';
    res.currentOutputTranscription = '';
  }, []);

  const handleEndCall = useCallback(() => {
    cleanup();
    onEndCall();
  }, [cleanup, onEndCall]);
  
  const handleSwitchCamera = useCallback(async () => {
    if (videoDevices.length < 2 || !resourcesRef.current.inputAudioContext || !resourcesRef.current.scriptProcessor) return;

    const currentIndex = videoDevices.findIndex(device => device.deviceId === currentDeviceId);
    const nextDevice = videoDevices[(currentIndex + 1) % videoDevices.length];
    if (!nextDevice) return;

    setStatus('Switching camera...');

    try {
      streamRef.current?.getTracks().forEach(track => track.stop());

      const newStream = await navigator.mediaDevices.getUserMedia({
        audio: { sampleRate: 16000, channelCount: 1 },
        video: { deviceId: { exact: nextDevice.deviceId }, width: 640, height: 480 },
      });
      streamRef.current = newStream;

      if (videoRef.current) {
        videoRef.current.srcObject = newStream;
      }
      setCurrentDeviceId(nextDevice.deviceId);

      audioSourceNode.current?.disconnect();
      
      const res = resourcesRef.current;
      const newSource = res.inputAudioContext.createMediaStreamSource(newStream);
      newSource.connect(res.scriptProcessor);
      audioSourceNode.current = newSource;
      
      setStatus('Connected. You can start talking.');
    } catch (error) {
      console.error('Failed to switch camera:', error);
      setStatus('Failed to switch camera. Check permissions.');
    }
  }, [videoDevices, currentDeviceId]);

  useEffect(() => {
    // REVISED: Transcription logic to handle user and Aura separately for a clearer UI.
    const handleMessage = async (message: LiveServerMessage) => {
        resetInactivityTimer();
        const res = resourcesRef.current;

        // --- Handle Tool Calls ---
        if (message.toolCall) {
            for (const fc of message.toolCall.functionCalls) {
                if (fc.name === 'saveUserName' && fc.args.name) {
                    const newName = fc.args.name as string;
                    onSetName(newName);

                    // Respond to the model that the function was executed.
                    sessionPromiseRef.current?.then((session) => {
                        session.sendToolResponse({
                            functionResponses: {
                                id: fc.id,
                                name: fc.name,
                                response: { result: `Okay, I've remembered that his name is ${newName}.` },
                            }
                        });
                    });
                }
            }
        }

        if (!res.outputAudioContext) return;

        // --- Handle Transcription ---
        if (message.serverContent?.inputTranscription) {
            // If this is the first piece of user input, clear Aura's last message.
            if (res.currentInputTranscription === '') {
                setAuraTranscription('');
            }
            res.currentInputTranscription += message.serverContent.inputTranscription.text;
            setUserTranscription(`You: ${res.currentInputTranscription}`);
        }
        
        if (message.serverContent?.outputTranscription) {
            res.currentOutputTranscription += message.serverContent.outputTranscription.text;
            setAuraTranscription(`Aura: ${res.currentOutputTranscription}`);
        }
        
        if (message.serverContent?.turnComplete) {
            res.currentInputTranscription = '';
            res.currentOutputTranscription = '';
        }
        
        // --- Handle Audio Output ---
        const base64EncodedAudioString = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
        if (base64EncodedAudioString) {
            res.nextStartTime = Math.max(res.nextStartTime, res.outputAudioContext.currentTime);
            const audioBuffer = await decodeAudioData(decode(base64EncodedAudioString), res.outputAudioContext, 24000, 1);
            const source = res.outputAudioContext.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(res.outputAudioContext.destination);
            
            source.addEventListener('ended', () => res.sources.delete(source));
            
            source.start(res.nextStartTime);
            res.nextStartTime += audioBuffer.duration;
            res.sources.add(source);
        }

        if (message.serverContent?.interrupted) {
            for (const source of res.sources.values()) {
                source.stop();
                res.sources.delete(source);
            }
            res.nextStartTime = 0;
        }
    };

    const startCall = async () => {
        try {
            setStatus('Requesting permissions...');
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: { sampleRate: 16000, channelCount: 1 },
                video: { width: 640, height: 480 },
            });
            streamRef.current = stream;

            const devices = await navigator.mediaDevices.enumerateDevices();
            setVideoDevices(devices.filter(d => d.kind === 'videoinput'));
            const videoTrack = stream.getVideoTracks()[0];
            if (videoTrack) {
                setCurrentDeviceId(videoTrack.getSettings().deviceId || null);
            }
            
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
            }
            
            setStatus('Connecting to Aura...');
            const res = resourcesRef.current;
            res.ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
            res.outputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
            
            const systemInstruction = createLiveSystemInstruction(userName);

            sessionPromiseRef.current = res.ai.live.connect({
                model: 'gemini-2.5-flash-native-audio-preview-09-2025',
                callbacks: {
                    onopen: () => {
                        setStatus('Connected. You can start talking.');
                        resetInactivityTimer();
                        
                        res.inputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
                        const source = res.inputAudioContext.createMediaStreamSource(stream);
                        audioSourceNode.current = source;
                        // REVISED: Increased buffer size for more efficient audio processing and reduced latency.
                        res.scriptProcessor = res.inputAudioContext.createScriptProcessor(4096, 1, 1);
                        
                        res.scriptProcessor.onaudioprocess = (audioProcessingEvent) => {
                            const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
                            const l = inputData.length;
                            const int16 = new Int16Array(l);
                            for (let i = 0; i < l; i++) {
                                int16[i] = inputData[i] * 32768;
                            }
                            const pcmBlob: Blob = {
                                data: encode(new Uint8Array(int16.buffer)),
                                mimeType: 'audio/pcm;rate=16000',
                            };
                            sessionPromiseRef.current?.then((session) => {
                                session.sendRealtimeInput({ media: pcmBlob });
                            });
                        };
                        source.connect(res.scriptProcessor);
                        res.scriptProcessor.connect(res.inputAudioContext.destination);

                        res.frameInterval = window.setInterval(() => {
                            if (!videoRef.current || !canvasRef.current) return;
                            const video = videoRef.current;
                            const canvas = canvasRef.current;
                            const ctx = canvas.getContext('2d');
                            if (!ctx) return;
                            
                            canvas.width = video.videoWidth;
                            canvas.height = video.videoHeight;
                            ctx.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
                            
                            canvas.toBlob(async (blob) => {
                                if (blob) {
                                    const base64Data = await blobToBase64(blob);
                                    sessionPromiseRef.current?.then((session) => {
                                        session.sendRealtimeInput({
                                            media: { data: base64Data, mimeType: 'image/jpeg' }
                                        });
                                    });
                                }
                            }, 'image/jpeg', JPEG_QUALITY);
                        }, 1000 / FRAME_RATE);
                    },
                    onmessage: handleMessage,
                    onerror: (e: ErrorEvent) => {
                        console.error('Connection error:', e);
                        setStatus('Connection Error. Please try again.');
                    },
                    onclose: (e: CloseEvent) => {
                        setStatus('Call ended.');
                        cleanup();
                    },
                },
                config: {
                    responseModalities: [Modality.AUDIO],
                    speechConfig: {
                        voiceConfig: {prebuiltVoiceConfig: {voiceName: 'Zephyr'}},
                    },
                    systemInstruction: systemInstruction,
                    inputAudioTranscription: {},
                    outputAudioTranscription: {},
                    tools: [{functionDeclarations: [saveUserNameFunctionDeclaration]}, {googleSearch: {}}],
                },
            });
        } catch (error) {
            console.error('Failed to start video call:', error);
            setStatus('Failed to start call. Check permissions and connection.');
        }
    };

    startCall();

    return cleanup;
  }, [cleanup, onSetName, userName, resetInactivityTimer]);

  return (
    <div className="fixed inset-0 bg-black bg-opacity-90 flex flex-col items-center justify-center z-50">
        <video ref={videoRef} autoPlay muted className="w-full h-full object-cover"></video>
        <canvas ref={canvasRef} className="hidden"></canvas>
        
        <div className="absolute top-0 left-0 right-0 p-4 bg-gradient-to-b from-black/50 to-transparent">
            <p className="text-white text-lg font-semibold text-center">{status}</p>
        </div>
        
        {/* REVISED: Updated transcription view to show both user and Aura text */}
        <div className="absolute bottom-1/4 left-0 right-0 p-4 space-y-2">
            <p className="text-white/80 text-xl font-medium text-center drop-shadow-md">{userTranscription}</p>
            <p className="text-white text-2xl font-bold text-center drop-shadow-md">{auraTranscription}</p>
        </div>

        <div className="absolute bottom-8 flex items-center space-x-4">
            {videoDevices.length > 1 && (
                <button
                    onClick={handleSwitchCamera}
                    className="w-16 h-16 bg-gray-700 bg-opacity-50 rounded-full flex items-center justify-center hover:bg-opacity-75 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-black focus:ring-white"
                    aria-label="Switch camera"
                >
                    <SwitchCameraIcon />
                </button>
            )}
            <button
                onClick={handleEndCall}
                className="w-16 h-16 bg-red-600 rounded-full flex items-center justify-center hover:bg-red-700 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-black focus:ring-red-500"
                aria-label="End call"
            >
                <HangupIcon />
            </button>
        </div>
    </div>
  );
};

export default VideoCall;
