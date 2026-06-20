'use client';

import { useState } from 'react';

export default function SubmitterDashboard() {
  const [content, setContent] = useState('');
  const [channelId, setChannelId] = useState('1');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ text: '', type: '' });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim()) return;

    setLoading(true);
    setMessage({ text: '', type: '' });

    try {
      const res = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, channelId }),
      });
      const data = await res.json();
      if (data.success) {
        setMessage({
          text: data.submission.auto_approved
            ? 'Bypassed moderation! Message is now live on the channel.'
            : 'Submitted successfully to the moderation queue!',
          type: 'success'
        });
        setContent('');
      } else {
        setMessage({ text: data.error || 'Submission failed.', type: 'error' });
      }
    } catch (err) {
      setMessage({ text: 'Failed to connect to server.', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#fafafa] flex flex-col justify-between py-16 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-md mx-auto space-y-8">
        
        {/* Title Block */}
        <div className="text-left space-y-2">
          <span className="mono-font inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase bg-[#111111]/5 text-[#111111]/60">
            Phase 1 • Submitter Node
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#111111]">
            Atlas Submitter
          </h1>
          <p className="text-sm text-[#6b7280]">
            Pencil down ideas, quotes, or YouTube video links to project onto creator displays.
          </p>
        </div>

        {/* Form Card */}
        <div className="apple-card p-8 bg-white border border-[#eaeaea]">
          <form onSubmit={handleSubmit} className="space-y-6">
            
            <div>
              <label htmlFor="channel" className="block text-xs font-bold uppercase tracking-wider text-[#6b7280] mb-2">
                Target Display Channel
              </label>
              <select
                id="channel"
                value={channelId}
                onChange={(e) => setChannelId(e.target.value)}
                className="w-full px-4 py-3 bg-white border border-[#eaeaea] rounded-xl focus:outline-none focus:border-[#4f46e5] text-sm text-[#111111] transition duration-150"
              >
                <option value="1">Channel 1</option>
                <option value="2">Channel 2</option>
                <option value="3">Channel 3</option>
              </select>
            </div>

            <div>
              <label htmlFor="content" className="block text-xs font-bold uppercase tracking-wider text-[#6b7280] mb-2">
                Broadcast Content
              </label>
              <textarea
                id="content"
                rows="4"
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Type a message or paste a YouTube link (e.g. https://www.youtube.com/watch?v=...)"
                className="w-full px-4 py-3 bg-white border border-[#eaeaea] rounded-xl focus:outline-none focus:border-[#4f46e5] text-sm text-[#111111] placeholder-zinc-400 resize-none transition duration-150"
              />
              <div className="flex items-start gap-1.5 text-[10px] text-[#6b7280] mt-1.5 leading-relaxed">
                <svg className="w-3.5 h-3.5 fill-current text-[#6b7280] shrink-0 mt-0.5" viewBox="0 0 24 24">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h-2v-2h4v8zm0-10h-2V7h2v2z" />
                </svg>
                <span>Links from YouTube will automatically embed and play inline on the display node.</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex justify-center py-3.5 px-4 border border-transparent rounded-xl text-sm font-bold text-white bg-[#111111] hover:bg-[#222] focus:outline-none active:scale-[0.98] disabled:opacity-30 disabled:cursor-not-allowed shadow-sm transition duration-150"
            >
              {loading ? 'Routing...' : 'Submit'}
            </button>
          </form>

          {message.text && (
            <div
              className={`mt-6 p-4 rounded-xl text-xs border ${
                message.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-100'
                  : 'bg-rose-50 text-rose-800 border-rose-100'
              }`}
            >
              {message.text}
            </div>
          )}
        </div>

        {/* Links bar */}
        <div className="flex justify-center gap-6 text-xs text-[#6b7280] font-bold">
          <a href="/moderate" className="hover:text-[#111111] transition">
            Moderator Board
          </a>
          <span className="text-zinc-300">|</span>
          <a href="/display/1" className="hover:text-[#111111] transition">
            Display Channel 1
          </a>
        </div>
      </div>
      
      <footer className="text-center pt-8">
        <p className="mono-font text-[9px] text-[#6b7280] uppercase tracking-widest">
          Open Sourced - <a href="https://reddit.com/u/clovea_xd">@clovea</a>
        </p>
      </footer>
    </main>
  );
}
