import React from 'react';
import { Message } from '../types';
import AudioPlayer from './AudioPlayer';

interface MessageBubbleProps {
  message: Message;
}

const MessageBubble: React.FC<MessageBubbleProps> = ({ message }) => {
  const isUser = message.sender === 'user';

  const userBubbleClasses = 'bg-blue-500 text-white rounded-l-xl rounded-tr-xl rounded-br-sm';
  const auraBubbleClasses = 'bg-white text-slate-700 rounded-r-xl rounded-tl-sm rounded-bl-xl shadow-sm';
  
  return (
    <div className={`flex items-end gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}>
      {!isUser && (
        <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center text-white font-bold text-sm self-end">
          A
        </div>
      )}
      <div
        className={`max-w-md lg:max-w-2xl p-1.5 ${isUser ? 'bg-blue-500' : 'bg-white'} ${isUser ? userBubbleClasses : auraBubbleClasses}`}
        style={{ overflowWrap: 'break-word', wordWrap: 'break-word' }}
      >
        {message.audioUrl ? (
          <AudioPlayer audioUrl={message.audioUrl} />
        ) : (
          <>
            {message.imageUrl && (
              <img 
                src={message.imageUrl} 
                alt="Chat content" 
                className="rounded-lg w-full h-auto mb-2"
              />
            )}
            {message.text && (
               <div className="px-2.5 pb-1.5 whitespace-pre-wrap">
                 {message.text}
               </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default MessageBubble;
