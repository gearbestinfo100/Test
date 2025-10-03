import React from 'react';

const TypingIndicator: React.FC = () => {
  return (
    <div className="flex items-end gap-2 justify-start">
      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center text-white font-bold text-sm">
        A
      </div>
      <div className="px-4 py-3 bg-white rounded-r-xl rounded-tl-sm rounded-bl-xl shadow-sm">
        {/* SVG-based bouncing dots animation */}
        <svg
          height="20"
          width="40"
          viewBox="0 0 40 20"
          className="fill-current text-slate-400"
        >
          <circle cx="6" cy="12" r="4">
            <animate
              attributeName="cy"
              values="12;8;12"
              dur="0.6s"
              repeatCount="indefinite"
              begin="0.1s"
            />
          </circle>
          <circle cx="20" cy="12" r="4">
            <animate
              attributeName="cy"
              values="12;8;12"
              dur="0.6s"
              repeatCount="indefinite"
              begin="0.2s"
            />
          </circle>
          <circle cx="34" cy="12" r="4">
            <animate
              attributeName="cy"
              values="12;8;12"
              dur="0.6s"
              repeatCount="indefinite"
              begin="0.3s"
            />
          </circle>
        </svg>
      </div>
    </div>
  );
};

export default TypingIndicator;
