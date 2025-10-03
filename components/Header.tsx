import React from 'react';
import TrashIcon from './icons/TrashIcon';
import VideoCallIcon from './icons/VideoCallIcon';
import PhoneIcon from './icons/PhoneIcon';
import MemoryIcon from './icons/MemoryIcon';

interface HeaderProps {
  onNewChat: () => void;
  onToggleVideoCall: () => void;
  onToggleVoiceCall: () => void;
  onToggleMemories: () => void;
  isMemoryEnabled: boolean;
}

const Header: React.FC<HeaderProps> = ({ onNewChat, onToggleVideoCall, onToggleVoiceCall, onToggleMemories, isMemoryEnabled }) => {
  return (
    <header className="flex-shrink-0 bg-white shadow-md z-10">
      <div className="flex items-center justify-between p-4 border-b">
        <div className="flex items-center space-x-3">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center">
            <span className="text-2xl font-bold text-white">A</span>
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800">Aura</h1>
            <p className="text-sm text-green-500">Online</p>
          </div>
        </div>
        <div className="flex items-center space-x-2">
          {isMemoryEnabled && (
            <button
              onClick={onToggleMemories}
              className="p-2 text-slate-500 rounded-full hover:bg-slate-100 hover:text-slate-700 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              aria-label="View memories"
            >
              <MemoryIcon />
            </button>
          )}
          <button
            onClick={onToggleVoiceCall}
            className="p-2 text-slate-500 rounded-full hover:bg-slate-100 hover:text-slate-700 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            aria-label="Start voice call"
          >
            <PhoneIcon />
          </button>
          <button
            onClick={onToggleVideoCall}
            className="p-2 text-slate-500 rounded-full hover:bg-slate-100 hover:text-slate-700 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            aria-label="Start video call"
          >
            <VideoCallIcon />
          </button>
          <button
            onClick={onNewChat}
            className="p-2 text-slate-500 rounded-full hover:bg-slate-100 hover:text-slate-700 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            aria-label="Start new chat"
          >
            <TrashIcon />
          </button>
        </div>
      </div>
    </header>
  );
};

export default Header;
