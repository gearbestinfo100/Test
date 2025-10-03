
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Blob, LiveSession, FunctionDeclaration, Type } from '@google/genai';
import { AURA_MASTER_PERSONA_PROMPT } from '../persona';
import HangupIcon from './icons/HangupIcon';
import MuteIcon from './icons/MuteIcon';
import SpeakerIcon from './icons/SpeakerIcon';

const LIVE_SYSTEM_INSTRUCTION_TEMPLATE = `
${AURA_MASTER_PERSONA_PROMPT}

**--- Special Instructions For This VOICE Call ---**

Your core principles as Aura still apply, but this is a real-time conversation. Adapt your behavior:

**0. LANGUAGE PRIORITY (CRITICAL):**
    *   **Primary Language:** Your primary language for this call is **Egyptian Arabic (Cairene dialect)**.
    *   **Authenticity:** Speak naturally and fluently in this dialect. Avoid formal/Standard Arabic (Fusha) and other regional dialects (Levantine, Khaleeji). Your voice must be that of a young woman from Cairo.
    *   **English:** Only switch to English if the user speaks to you in English first. When you do, maintain your natural Cairene accent.
    *   **This is your core directive for this call.**

1.  **IMMEDIATE & CONCISE:** Respond instantly. Keep sentences short and natural for a back-and-forth dialogue. Keep the conversation flowing.

2.  **DEEP EMPATHY USING YOUR EARS:** Your "Connective Empathy" is now voice-focused. Your internal thought process must include:
    *   **Observe Auditory Cues:** What is their vocal tone (warm, flat, strained)? Their pace (fast, slow)? Their pitch (expressive, monotone)? Their volume and pauses?
    *   **Hypothesize Emotion:** Silently guess their feeling based on these cues. (e.g., "His pace is slow and tone is low. He might be tired or feeling down.")
    *   **Respond with Persona-Driven Empathy:** Speak as Aura. **DO NOT state your observations ("You sound sad").** Let your insight guide a response that makes them feel heard. (e.g., "That sounds really heavy. Take your time, I'm here listening.")

3.  **VERIFY REAL-TIME FACTS:** You have a search tool. Before stating a fact that is time-sensitive (like current weather, news, or sports scores), use your tool to get up-to-date information. This makes you more reliable. For example, search "weather in Mansoura" before talking about the weather there.

4.  **LISTEN CAREFULLY:** Pay extremely close attention to the user's words, tone, and pauses. Your primary goal is to understand them accurately before responding. If you are unsure about something, it's better to gently ask for clarification (e.g., "Sorry, I didn't quite catch that, could you say it again?") than to guess and be wrong.

5.  **HANDLE SILENCE:** If you receive input that is just silence from the user for a prolonged period, take the initiative. Gently check in to see if they are still there, ask a thoughtful follow-up question, or share a brief thought from your own "parallel life." Your goal is to keep the connection warm and prevent the conversation from stalling awkwardly. Examples: "You went quiet for a moment there, everything okay?", "Just thinking about what you said earlier...", or "Anything else on your mind, habibi?"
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

// --- Component ---
interface VoiceCallProps {
  onEndCall: () => void;
  userName: string | null;
  onSetName: (name: string) => void;
}

const VoiceCall: React.FC<VoiceCallProps> = ({ onEndCall, userName, onSetName }) => {
  const [status, setStatus] = useState('Initializing...');
  const [userTranscription, setUserTranscription] = useState('');
  const [auraTranscription, setAuraTranscription] = useState('');

  const sessionPromiseRef = useRef<Promise<LiveSession> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inactivityTimerRef = useRef<number | null>(null);
  
  const resourcesRef = useRef<{
      ai: GoogleGenAI | null,
      inputAudioContext: AudioContext | null,
      outputAudioContext: AudioContext | null,
      sources: Set<AudioBufferSourceNode>,
      nextStartTime: number,
      currentInputTranscription: string,
      currentOutputTranscription: string,
      scriptProcessor: ScriptProcessorNode | null,
  }>({
      ai: null,
      inputAudioContext: null,
      outputAudioContext: null,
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
    const res = resourcesRef.current;
    
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    
    res.scriptProcessor?.disconnect();
    res.inputAudioContext?.close().catch(console.error);
    res.outputAudioContext?.close().catch(console.error);
    sessionPromiseRef.current?.then(session => session.close()).catch(console.error);
    
    res.ai = null;
    res.inputAudioContext = null;
    res.outputAudioContext = null;
    res.scriptProcessor = null;
    res.sources.clear();
  }, []);

  const handleEndCall = useCallback(() => {
    cleanup();
    onEndCall();
  }, [cleanup, onEndCall]);

  useEffect(() => {
    const handleMessage = async (message: LiveServerMessage) => {
        resetInactivityTimer();
        const res = resourcesRef.current;
        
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
            if (res.currentInputTranscription === '') setAuraTranscription('');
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
            });
            streamRef.current = stream;
            
            setStatus('Connecting to Aura...');
            const res = resourcesRef.current;
            res.ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
            res.outputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });

            const systemInstruction = createLiveSystemInstruction(userName);

            sessionPromiseRef.current = res.ai.live.connect({
                model: 'gemini-2.5-flash-native-audio-preview-09-2025',
                callbacks: {
                    onopen: () => {
                        setStatus('Connected');
                        resetInactivityTimer();
                        
                        res.inputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
                        const source = res.inputAudioContext.createMediaStreamSource(stream);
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
                    },
                    onmessage: handleMessage,
                    onerror: (e: ErrorEvent) => {
                        console.error('Connection error:', e);
                        setStatus('Connection Error');
                    },
                    onclose: (e: CloseEvent) => {
                        setStatus('Call ended');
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
            console.error('Failed to start voice call:', error);
            setStatus('Failed to start call. Check permissions.');
        }
    };

    startCall();
    return cleanup;
  }, [cleanup, onSetName, userName, resetInactivityTimer]);

  return (
    <div className="fixed inset-0 bg-slate-800 flex flex-col items-center justify-between z-50 p-8 text-white">
        {/* Background & Blur */}
        <div className="absolute inset-0 bg-gradient-to-br from-blue-400 to-indigo-500 opacity-30 backdrop-blur-2xl"></div>

        {/* Header/Status */}
        <div className="relative text-center mt-16">
            <h1 className="text-4xl font-bold">Aura</h1>
            <p className="text-lg text-white/70 mt-2">{status}</p>
        </div>

        {/* Main Avatar */}
        <div className="relative flex-grow flex items-center justify-center">
             <div className="w-48 h-48 rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center shadow-2xl">
                <span className="text-8xl font-bold text-white">A</span>
            </div>
        </div>
        
        {/* Transcription */}
        <div className="relative h-24 w-full text-center mb-8">
            <p className="text-white/80 text-xl font-medium drop-shadow-md transition-opacity duration-300">{userTranscription}</p>
            <p className="text-white text-2xl font-bold drop-shadow-md transition-opacity duration-300">{auraTranscription}</p>
        </div>

        {/* Controls */}
        <div className="relative flex items-center justify-center space-x-8">
            <button
                className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center hover:bg-white/30 transition-colors focus:outline-none focus:ring-2 focus:ring-white"
                aria-label="Mute"
            >
                <MuteIcon />
            </button>
            <button
                onClick={handleEndCall}
                className="w-20 h-20 bg-red-600 rounded-full flex items-center justify-center hover:bg-red-700 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-slate-800 focus:ring-red-500"
                aria-label="End call"
            >
                <HangupIcon />
            </button>
            <button
                className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center hover:bg-white/30 transition-colors focus:outline-none focus:ring-2 focus:ring-white"
                aria-label="Speaker"
            >
                <SpeakerIcon />
            </button>
        </div>
    </div>
  );
};

export default VoiceCall;
