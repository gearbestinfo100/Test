import React, { useState } from 'react';

interface OnboardingProps {
  onNameSubmit: (name: string) => void;
}

const Onboarding: React.FC<OnboardingProps> = ({ onNameSubmit }) => {
  const [name, setName] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim()) {
      onNameSubmit(name.trim());
    }
  };

  return (
    <div className="flex flex-col items-center justify-center h-screen bg-slate-100 text-center p-4">
        <div className="w-24 h-24 rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center mb-6 shadow-lg">
            <span className="text-6xl font-bold text-white">A</span>
        </div>
        <h1 className="text-4xl font-bold text-slate-800 mb-2">Welcome to Aura</h1>
        <p className="text-slate-600 max-w-md mb-8">
            I'm Aura, your personal AI companion. To make our chats more personal, could you tell me your name?
        </p>
        <form onSubmit={handleSubmit} className="w-full max-w-sm flex flex-col items-center gap-4">
            <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="What should I call you?"
                className="w-full px-4 py-3 text-center bg-white text-slate-800 placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm"
                aria-label="Your Name"
                required
            />
            <button
                type="submit"
                disabled={!name.trim()}
                className="w-full px-6 py-3 bg-blue-500 text-white font-semibold rounded-lg shadow-md hover:bg-blue-600 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:bg-blue-300 disabled:cursor-not-allowed"
            >
                Start Chatting
            </button>
        </form>
    </div>
  );
};

export default Onboarding;
