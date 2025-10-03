import React from 'react';

const MemoryIcon: React.FC = () => {
  return (
    <svg 
        xmlns="http://www.w3.org/2000/svg" 
        width="24" 
        height="24" 
        viewBox="0 0 24 24" 
        fill="none" 
        stroke="currentColor" 
        strokeWidth="2" 
        strokeLinecap="round" 
        strokeLinejoin="round" 
        className="w-5 h-5"
    >
        <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v0A2.5 2.5 0 0 1 9.5 7v0A2.5 2.5 0 0 1 7 4.5v0A2.5 2.5 0 0 1 9.5 2Z"/>
        <path d="M14.5 2A2.5 2.5 0 0 1 17 4.5v0A2.5 2.5 0 0 1 14.5 7v0A2.5 2.5 0 0 1 12 4.5v0A2.5 2.5 0 0 1 14.5 2Z"/>
        {/* FIX: Removed duplicate `d` attribute which caused a JSX error. */}
        <path d="M12 18H5c-1.1 0-2-.9-2-2v-1a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v1c0 1.1-.9 2-2 2h-2.5"/>
        <path d="M12 18V9"/>
        <path d="M18.5 13a2.5 2.5 0 0 1 0 5"/>
        <path d="M5.5 13a2.5 2.5 0 0 0 0 5"/>
        <path d="M12 22a2.5 2.5 0 0 1 0-5"/>
    </svg>
  );
};

export default MemoryIcon;