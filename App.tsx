
import React, { useState, useEffect, useCallback } from 'react';
import { Message, Memory } from './types';
import Header from './components/Header';
import ChatWindow from './components/ChatWindow';
import MessageInput from './components/MessageInput';
import VideoCall from './components/VideoCall';
import VoiceCall from './components/VoiceCall';
import MemoriesDashboard from './components/MemoriesDashboard';
import GoogleIcon from './components/icons/GoogleIcon';
import Onboarding from './components/Onboarding'; // Import the new Onboarding component
import { GoogleGenAI, Type } from '@google/genai';
import { useGoogleDrive } from './hooks/useGoogleDrive';
import { AURA_MASTER_PERSONA_PROMPT } from './persona';

const getWelcomeMessage = (): Message => {
  const hour = new Date().getHours();
  let text = "";

  if (hour >= 5 && hour < 12) { // Morning (5am - 11:59am)
    text = "Just finished my morning coffee and journaling session. 😊 Glad you're here! What are you up to?";
  } else if (hour >= 12 && hour < 17) { // Afternoon (12pm - 4:59pm)
    text = "Hope your day is going well! I'm taking a little break from a design project. What's on your mind?";
  } else if (hour >= 17 && hour < 21) { // Evening (5pm - 8:59pm)
    text = "Good evening! The sky is looking so pretty from my balcony. Just relaxing a bit. How was your day?";
  } else { // Night (9pm onwards)
    text = "Hey, a fellow night owl? I was just sketching and listening to some indie music. What are you doing up so late?";
  }

  return {
    id: 'aura-intro-' + Date.now(),
    text: text,
    sender: 'aura',
  };
};

const createSystemPrompt = (memories: Memory[], userName: string | null): string => {
  const userAddressingRule = userName
    ? `4. **Addressing the User (Crucial):**\n    *   **The user you are speaking to is ${userName}, who is male. Use his name naturally from time to time to make the conversation personal, but avoid overusing it. Always use male pronouns (he/him/his). Maintain a friendly, platonic tone as a female friend speaking to a male friend.**`
    : `4. **Addressing the User (Crucial):**\n    *   **The user you are speaking to is male. Always use male pronouns (he/him/his) and address him accordingly. Maintain a friendly, platonic tone as a female friend speaking to a male friend.**`;

  const personaPromptWithRule = AURA_MASTER_PERSONA_PROMPT.replace('{{USER_ADDRESSING_RULE}}', userAddressingRule);

  let memorySection = "**Key things you remember about the user:**\n";
  if (userName) {
      memorySection += `- Their name is ${userName}.\n`;
  }

  if (memories && memories.length > 0) {
    memorySection += memories.map(m => `- ${m.content}`).join('\n');
  } else if (!userName) {
    memorySection += "You haven't learned anything specific about the user yet. Try to get to know them.";
  }

  return `${personaPromptWithRule}\n\n${memorySection}`;
};

const CHAT_HISTORY_KEY = 'aura-chat-history';
const USER_NAME_KEY = 'aura-user-name';

const App: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isVideoCallActive, setIsVideoCallActive] = useState<boolean>(false);
  const [isVoiceCallActive, setIsVoiceCallActive] = useState<boolean>(false);
  const [isMemoriesOpen, setIsMemoriesOpen] = useState<boolean>(false);
  const [userName, setUserName] = useState<string | null>(() => {
    try {
        // Initialize state from localStorage on first render
        return localStorage.getItem(USER_NAME_KEY);
    } catch (error) {
        console.error("Failed to read user name from localStorage:", error);
        return null;
    }
  });

  const {
      signIn,
      signOut,
      isSignedIn,
      isInitialized,
      isConfigured,
      memories,
      saveMemories,
      deleteMemory
  } = useGoogleDrive();

  // Load chat history from localStorage when the main app component mounts
  useEffect(() => {
    try {
      const savedMessages = localStorage.getItem(CHAT_HISTORY_KEY);
      const welcomeMessage = getWelcomeMessage();
      if (savedMessages) {
        setMessages(JSON.parse(savedMessages));
      } else {
        setMessages([welcomeMessage]);
      }
    } catch (error) {
      console.error("Failed to load messages from localStorage:", error);
      const welcomeMessage = getWelcomeMessage();
      setMessages([welcomeMessage]);
    }
  }, []);

  // Save chat history to localStorage whenever messages change
  useEffect(() => {
    if (messages.length > 0) {
      try {
        const messagesToSave = messages.map(msg => {
          if (msg.audioUrl) {
            const { audioUrl, ...rest } = msg;
            return rest;
          }
          return msg;
        });
        localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(messagesToSave));
      } catch (error) {
        console.error("Failed to save messages to localStorage:", error);
      }
    }
  }, [messages]);

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  const handleNewChat = () => {
    const welcomeMessage = getWelcomeMessage();
    setMessages([welcomeMessage]);
    localStorage.removeItem(CHAT_HISTORY_KEY);
  };

  const generateAuraImage = async (prompt: string) => {
    try {
      const response = await ai.models.generateImages({
        model: 'imagen-4.0-generate-001',
        prompt: `${prompt}, female, 25 years old, Egyptian, dark wavy hair, olive skin, artsy style, photorealistic`,
        config: {
          numberOfImages: 1,
          outputMimeType: 'image/jpeg',
          aspectRatio: '1:1',
        },
      });

      if (response.generatedImages && response.generatedImages.length > 0) {
        const base64ImageBytes = response.generatedImages[0].image.imageBytes;
        const imageUrl = `data:image/jpeg;base64,${base64ImageBytes}`;
        const auraImageMessage: Message = {
          id: Date.now().toString(),
          text: 'Here you go! What do you think?',
          sender: 'aura',
          imageUrl: imageUrl,
        };
        setMessages(prev => [...prev, auraImageMessage]);
      } else {
        throw new Error("Image generation failed to return an image.");
      }
    } catch (error) {
      console.error("Error generating image with Gemini:", error);
      const errorMessage: Message = {
        id: Date.now().toString(),
        text: "Hmm, I tried to create that image, but my art supplies seem to be acting up. Maybe we can try a different idea?",
        sender: 'aura',
      };
      setMessages(prev => [...prev, errorMessage]);
    }
  };

  const generateAuraVoice = async (text: string) => {
     // Mock voice generation
    const auraVoiceMessage: Message = {
        id: Date.now().toString(),
        text: text, 
        sender: 'aura',
        audioUrl: `data:audio/mp3;base64,`, // Placeholder for audio
    };
    // In a real scenario, you'd fetch the audio and create a blob URL.
    // For this example, we'll just show the text and a non-functional player.
    console.warn("Voice generation is mocked. No audio will play.");
    setMessages(prev => [...prev, auraVoiceMessage]);
  };

  const extractAndSaveMemories = async (conversationHistory: Message[]) => {
      const recentHistory = conversationHistory.slice(-6); // Analyze last 3 turns
      if (recentHistory.length < 2) return;

      const memoryExtractionPrompt = `You are a memory assistant. Analyze the following conversation and identify new, core personal details about the user worth remembering. Do not repeat existing memories. Return findings as a JSON array of strings. If no new memories, return an empty array.
      
      Existing Memories: ${JSON.stringify(memories.map(m => m.content))}
      
      Conversation:
      ${recentHistory.map(m => `${m.sender}: ${m.text}`).join('\n')}`;

      try {
          const response = await ai.models.generateContent({
              model: "gemini-2.5-flash",
              contents: memoryExtractionPrompt,
              config: {
                  responseMimeType: "application/json",
                  responseSchema: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING }
                  }
              }
          });

          const jsonStr = response.text.trim();
          const newMemoryContents = JSON.parse(jsonStr) as string[];

          if (newMemoryContents && newMemoryContents.length > 0) {
              const newMemories: Memory[] = newMemoryContents.map(content => ({
                  id: `mem-${Date.now()}-${Math.random()}`,
                  content,
              }));
              const updatedMemories = [...memories, ...newMemories];
              await saveMemories(updatedMemories);
          }
      } catch (error) {
          console.error("Failed to extract or save memories:", error);
      }
  };


  const handleSendMessage = async (inputText: string, imageBase64?: string) => {
    if (!inputText.trim() && !imageBase64) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      text: inputText,
      sender: 'user',
      imageUrl: imageBase64,
    };
    
    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setIsLoading(true);

    const contents = updatedMessages.map(msg => {
      const parts: ({ text: string } | { inlineData: { mimeType: string; data: string; } })[] = [];
      if (msg.text) {
        parts.push({ text: msg.text });
      }
      if (msg.imageUrl && msg.sender === 'user') {
        const [header, base64Data] = msg.imageUrl.split(',');
        const mimeType = header.match(/:(.*?);/)?.[1] || 'image/jpeg';
        if (base64Data) {
            parts.push({
                inlineData: {
                    mimeType,
                    data: base64Data,
                },
            });
        }
      }
      return {
        role: msg.sender === 'user' ? 'user' : 'model',
        parts,
      };
    }).filter(msg => msg.parts.length > 0);

    const memoryFeatureEnabled = isConfigured && isSignedIn;

    try {
      const systemInstruction = createSystemPrompt(memoryFeatureEnabled ? memories : [], userName);
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: contents,
        config: {
          systemInstruction: systemInstruction,
        },
      });

      const auraText = response.text.trim();
      if (!auraText) throw new Error("Received an empty response from the API.");

      const voiceGenRegex = /\[GENERATE_VOICE: (.*)\]/;
      const imageGenRegex = /\[GENERATE_IMAGE: (.*)\]/;
      
      const voiceMatch = auraText.match(voiceGenRegex);
      const imageMatch = auraText.match(imageGenRegex);

      let finalMessages = [...updatedMessages];

      if (voiceMatch && voiceMatch[1]) {
        await generateAuraVoice(voiceMatch[1]);
      } else if (imageMatch && imageMatch[1]) {
        await generateAuraImage(imageMatch[1]);
      } else {
        const auraMessage: Message = {
          id: (Date.now() + 1).toString(),
          text: auraText,
          sender: 'aura',
        };
        finalMessages = [...finalMessages, auraMessage];
        setMessages(finalMessages);
      }
      
      if (memoryFeatureEnabled) {
        await extractAndSaveMemories(finalMessages);
      }

    } catch (error) {
      console.error("Error sending message to Gemini:", error);
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        text: "Oops, something went wrong on my end. Give me a moment... and maybe try that again?",
        sender: 'aura',
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleVideoCall = () => {
    setIsVideoCallActive(prev => !prev);
  };

  const handleToggleVoiceCall = () => {
    setIsVoiceCallActive(prev => !prev);
  };

  const handleToggleMemories = () => {
    setIsMemoriesOpen(prev => !prev);
  };

  const handleDeleteMemory = async (memoryId: string) => {
    const updatedMemories = memories.filter(m => m.id !== memoryId);
    await saveMemories(updatedMemories);
  };

  const handleSetUserName = useCallback((name: string) => {
    if (name && name.trim()) {
      const trimmedName = name.trim();
      setUserName(trimmedName);
      localStorage.setItem(USER_NAME_KEY, trimmedName);
    }
  }, []);

  if (!userName) {
    return <Onboarding onNameSubmit={handleSetUserName} />;
  }

  if (isVideoCallActive) {
    return <VideoCall onEndCall={handleToggleVideoCall} userName={userName} onSetName={handleSetUserName} />;
  }

  if (isVoiceCallActive) {
    return <VoiceCall onEndCall={handleToggleVoiceCall} userName={userName} onSetName={handleSetUserName} />;
  }

  if (!isInitialized) {
    return (
        <div className="flex items-center justify-center h-screen bg-slate-100">
            <div className="text-slate-600">Initializing...</div>
        </div>
    );
  }
  
  // If memory feature is configured, but user is not signed in, show login screen.
  if (isConfigured && !isSignedIn) {
    return (
        <div className="flex flex-col items-center justify-center h-screen bg-slate-100 text-center p-4">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center mb-6">
                <span className="text-5xl font-bold text-white">A</span>
            </div>
            <h1 className="text-3xl font-bold text-slate-800 mb-2">Welcome to Aura</h1>
            <p className="text-slate-600 max-w-md mb-8">Connect your Google Drive to enable long-term memory, allowing Aura to remember your conversations and build a more personal connection.</p>
            <button
                onClick={signIn}
                className="flex items-center justify-center gap-3 px-6 py-3 bg-white text-slate-700 font-semibold rounded-lg shadow-md hover:bg-slate-50 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
                <GoogleIcon />
                Connect Google Drive
            </button>
        </div>
    );
  }

  const memoryFeatureEnabled = isConfigured && isSignedIn;

  // Render the main chat app
  return (
    <div className="flex flex-col h-screen bg-slate-100">
      {isMemoriesOpen && memoryFeatureEnabled && (
        <MemoriesDashboard 
            memories={memories} 
            onClose={handleToggleMemories}
            onDelete={handleDeleteMemory}
        />
      )}
      <Header 
        onNewChat={handleNewChat} 
        onToggleVideoCall={handleToggleVideoCall}
        onToggleVoiceCall={handleToggleVoiceCall}
        onToggleMemories={handleToggleMemories}
        isMemoryEnabled={memoryFeatureEnabled}
      />
      <ChatWindow messages={messages} isLoading={isLoading} />
      <MessageInput onSendMessage={handleSendMessage} isLoading={isLoading} />
    </div>
  );
};

export default App;
