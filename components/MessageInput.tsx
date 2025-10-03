import React, { useState, useRef } from 'react';
import SendIcon from './icons/SendIcon';
import ImageIcon from './icons/ImageIcon';
import CloseIcon from './icons/CloseIcon';

interface MessageInputProps {
  onSendMessage: (text: string, imageBase64?: string) => void;
  isLoading: boolean;
}

const MessageInput: React.FC<MessageInputProps> = ({ onSendMessage, isLoading }) => {
  const [text, setText] = useState('');
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const removeImage = () => {
    setImagePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if ((text.trim() || imagePreview) && !isLoading) {
      onSendMessage(text, imagePreview || undefined);
      setText('');
      removeImage();
    }
  };
  
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e as any);
    }
  };

  return (
    <div className="flex-shrink-0 bg-white border-t p-4">
      <div className="max-w-4xl mx-auto">
        {imagePreview && (
          <div className="relative w-24 h-24 mb-2 p-1 border rounded-lg">
            <img src={imagePreview} alt="Preview" className="w-full h-full object-cover rounded" />
            <button
              onClick={removeImage}
              className="absolute -top-2 -right-2 w-6 h-6 bg-slate-600 text-white rounded-full flex items-center justify-center hover:bg-slate-800 transition-colors"
              aria-label="Remove image"
            >
              <CloseIcon />
            </button>
          </div>
        )}
        <form onSubmit={handleSubmit} className="flex items-center space-x-4">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleImageChange}
            className="hidden"
            accept="image/png, image/jpeg, image/webp"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading}
            className="flex-shrink-0 w-12 h-12 bg-slate-100 text-slate-600 rounded-full flex items-center justify-center disabled:opacity-50 hover:bg-slate-200 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            aria-label="Attach image"
          >
            <ImageIcon />
          </button>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type your message..."
            className="flex-grow p-3 bg-slate-100 text-slate-800 placeholder:text-slate-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            rows={1}
            disabled={isLoading}
          />
          <button
            type="submit"
            disabled={isLoading || (!text.trim() && !imagePreview)}
            className="flex-shrink-0 w-12 h-12 bg-blue-500 text-white rounded-full flex items-center justify-center disabled:bg-blue-300 disabled:cursor-not-allowed hover:bg-blue-600 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
          >
            <SendIcon />
          </button>
        </form>
      </div>
    </div>
  );
};

export default MessageInput;
