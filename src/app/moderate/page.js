'use client';

import { useState, useEffect, useCallback } from 'react';
import { getYouTubeId } from '@/lib/youtube';

export default function ModeratorPanel() {
  const [moderatorName, setModeratorName] = useState('');
  const [isNameSet, setIsNameSet] = useState(false);
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [channelFilter, setChannelFilter] = useState('all');
  const [activeModerators, setActiveModerators] = useState(0);
  const [cooldowns, setCooldowns] = useState({}); // Track local 2s click cooldowns
  const [errorMessage, setErrorMessage] = useState('');
  const [showFallbackInfo, setShowFallbackInfo] = useState(false);

  const fetchSubmissions = useCallback(async () => {
    try {
      const res = await fetch(`/api/submissions?status=PENDING_MODERATION`);
      const data = await res.json();
      if (data.success) {
        setSubmissions(data.submissions);
      }
    } catch (err) {
      console.error('Error fetching submissions:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Check local storage for session name
  useEffect(() => {
    const storedName = localStorage.getItem('moderator_name');
    if (storedName) {
      setModeratorName(storedName);
      setIsNameSet(true);
    }
    fetchSubmissions();
  }, [fetchSubmissions]);

  // Poll for submissions every 1.5 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      fetchSubmissions();
    }, 1500);
    return () => clearInterval(interval);
  }, [fetchSubmissions]);

  // Send periodic heartbeats every 20 seconds to match server presence rules
  useEffect(() => {
    if (!isNameSet || !moderatorName) return;
    const sendHeartbeat = async () => {
      try {
        const res = await fetch('/api/heartbeat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: moderatorName, role: 'moderator' }),
        });
        const data = await res.json();
        if (data.success) {
          setActiveModerators(data.activeModerators);
        }
      } catch (err) {
        console.error('Error sending heartbeat:', err);
      }
    };
    sendHeartbeat();
    const interval = setInterval(sendHeartbeat, 20000);
    return () => clearInterval(interval);
  }, [isNameSet, moderatorName]);

  const handleSaveName = (e) => {
    e.preventDefault();
    if (moderatorName.trim()) {
      localStorage.setItem('moderator_name', moderatorName.trim());
      setIsNameSet(true);
    }
  };

  const handleVote = async (submissionId, voteValue) => {
    if (!isNameSet) return;

    // Local cooldown check
    const now = Date.now();
    if (cooldowns[submissionId] && (now - cooldowns[submissionId] < 2000)) {
      setErrorMessage('Please wait before voting on this item again.');
      setTimeout(() => setErrorMessage(''), 2000);
      return;
    }

    // Set cooldown locally
    setCooldowns(prev => ({ ...prev, [submissionId]: now }));

    try {
      const res = await fetch('/api/submissions/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submissionId,
          moderatorId: moderatorName.trim(),
          voteValue, // 'approve' or 'reject'
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setErrorMessage(data.error || 'Vote submission failed.');
        setTimeout(() => setErrorMessage(''), 3000);
      } else {
        fetchSubmissions();
      }
    } catch (err) {
      console.error('Error casting vote:', err);
    }
  };

  const getChannelName = (id) => {
    return `Channel ${id}`;
  };

  const filteredSubmissions = submissions.filter(
    (sub) => channelFilter === 'all' || sub.channel_id.toString() === channelFilter
  );

  if (!isNameSet) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#fafafa] px-4 text-[#111111]">
        <div className="w-full max-w-md p-8 bg-white border border-[#eaeaea] rounded-2xl shadow-sm">
          <div className="text-center mb-6">
            <span className="mono-font inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase bg-[#111111]/5 text-[#111111]/60 mb-4">
              Phase 2 • Authentication
            </span>
            <h2 className="text-2xl font-bold tracking-tight">Moderator ID</h2>
            <p className="text-[#6b7280] text-sm mt-2">Enter your moderator username (Auth required).</p>
          </div>
          <form onSubmit={handleSaveName} className="space-y-4">
            <input
              type="text"
              required
              value={moderatorName}
              onChange={(e) => setModeratorName(e.target.value)}
              placeholder="e.g., Alex Johnson"
              className="w-full px-4 py-3 bg-white border border-[#eaeaea] rounded-xl focus:outline-none focus:border-[#4f46e5] text-sm text-[#111111] transition duration-150"
            />
            <button
              type="submit"
              className="w-full py-3.5 px-4 rounded-xl font-bold text-white bg-[#111111] hover:bg-[#222] transition duration-150 active:scale-[0.98]"
            >
              Verify & Enter
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#fafafa] text-[#111111] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-8">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-[#eaeaea] pb-8 gap-4">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <span className="mono-font inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase bg-[#111111]/5 text-[#111111]/60">
                Phase 2 • Moderation Queue
              </span>
              <span className="mono-font inline-flex items-center px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-700 border border-emerald-500/20">
                {activeModerators} Mod(s) Live
              </span>
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight mt-2">Moderation Dashboard</h1>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#6b7280]">Account</p>
              <p className="font-bold text-[#111111]">{moderatorName}</p>
            </div>
            <button
              onClick={() => {
                localStorage.removeItem('moderator_name');
                setIsNameSet(false);
              }}
              className="px-3 py-1.5 rounded-lg border border-[#eaeaea] hover:border-zinc-300 text-xs font-bold text-[#6b7280] hover:text-rose-600 transition flex items-center gap-1.5"
            >
              <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                <path d="M19 8l-4 4h3c0 3.31-2.69 6-6 6-1.01 0-1.97-.25-2.8-.7l-1.46 1.46C8.97 19.54 10.43 20 12 20c4.42 0 8-3.58 8-8h3l-4-4zM6 12c0-3.31 2.69-6 6-6 1.01 0 1.97.25 2.8.7l1.46-1.46C15.03 4.46 13.57 4 12 4c-4.42 0-8 3.58-8 8H1l4 4 4-4H6z" />
              </svg>
              Switch
            </button>
          </div>
        </div>


        {/* Global Error Banner */}
        {errorMessage && (
          <div className="p-4 rounded-xl text-xs border bg-rose-50 border-rose-100 text-rose-800 text-center font-semibold">
            {errorMessage}
          </div>
        )}

        {/* Filters */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#6b7280] mr-2">Filter:</span>
          {['all', '1', '2', '3'].map((ch) => (
            <button
              key={ch}
              onClick={() => setChannelFilter(ch)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold border transition ${
                channelFilter === ch
                  ? 'bg-[#111111] border-[#111111] text-white'
                  : 'bg-white border-[#eaeaea] text-[#6b7280] hover:text-[#111111]'
              }`}
            >
              {ch === 'all' ? 'All Channels' : getChannelName(parseInt(ch, 10))}
            </button>
          ))}
        </div>

        {/* Submission Cards */}
        {loading ? (
          <div className="text-center py-12 text-[#6b7280]">Loading moderation queue...</div>
        ) : filteredSubmissions.length === 0 ? (
          <div className="text-center py-20 border border-dashed border-[#eaeaea] rounded-2xl bg-white">
            <p className="text-[#6b7280] text-sm mb-2">No active submissions waiting for review.</p>
            <a href="/" className="text-sm font-bold text-[#4f46e5] hover:underline">
              Submit a new test message →
            </a>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredSubmissions.map((sub) => {
              const isButtonCooldown = cooldowns[sub.id] && (Date.now() - cooldowns[sub.id] < 2000);
              const ytId = getYouTubeId(sub.content);

              return (
                <div
                  key={sub.id}
                  className="apple-card p-6 bg-white border border-[#eaeaea] rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-6"
                >
                  <div className="space-y-4 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="mono-font text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#111111]/5 text-[#111111]/70">
                        {getChannelName(sub.channel_id)}
                      </span>
                      <span className="mono-font text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-500/10 text-amber-700 border border-amber-500/20">
                        PENDING REVIEW
                      </span>
                      <span className="text-[10px] text-[#6b7280]">
                        {new Date(sub.created_at).toLocaleTimeString()}
                      </span>
                    </div>

                    <div className="space-y-3">
                      <p className="text-[#111111] text-lg font-bold leading-snug">"{sub.content}"</p>
                      
                      {/* YouTube Thumbnail Preview */}
                      {ytId && (
                        <div className="relative w-48 aspect-video rounded-xl overflow-hidden border border-[#eaeaea] bg-zinc-50 shadow-sm group">
                          <img
                            src={`https://img.youtube.com/vi/${ytId}/mqdefault.jpg`}
                            alt="YouTube Thumbnail"
                            className="object-cover w-full h-full"
                          />
                          <div className="absolute inset-0 bg-black/10 flex items-center justify-center">
                            <span className="bg-[#111111]/90 text-white rounded-full p-2.5 shadow-md flex items-center justify-center">
                              <svg className="w-4 h-4 fill-current ml-0.5" viewBox="0 0 24 24">
                                <path d="M8 5v14l11-7z" />
                              </svg>
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mono-font text-[10px] text-[#6b7280] flex flex-wrap gap-4 pt-1">
                      <span>Active Moderators: <strong>{sub.moderator_snapshot}</strong></span>
                      <span>Target approvals: <strong>{sub.required_approvals}</strong> (Current: {sub.upvotes})</span>
                      <span>Target rejections: <strong>{sub.required_rejections}</strong> (Current: {sub.downvotes})</span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-3 bg-[#fafafa] p-2 rounded-xl border border-[#eaeaea]">
                    <button
                      onClick={() => handleVote(sub.id, 'reject')}
                      disabled={isButtonCooldown}
                      className="px-4 py-2 text-xs font-bold rounded-lg border border-[#eaeaea] hover:bg-rose-50 text-[#6b7280] hover:text-rose-600 disabled:opacity-30 transition"
                      title="Vote to Reject"
                    >
                      Reject
                    </button>

                    <div className="text-center min-w-[3.5rem] px-1">
                      <span className="mono-font text-xs font-bold block text-[#111111]">
                        {sub.upvotes} / {sub.downvotes}
                      </span>
                    </div>

                    <button
                      onClick={() => handleVote(sub.id, 'approve')}
                      disabled={isButtonCooldown}
                      className="px-4 py-2 text-xs font-bold rounded-lg border border-transparent bg-[#111111] hover:bg-[#222] text-white disabled:opacity-30 transition"
                      title="Vote to Approve"
                    >
                      Approve
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-8 flex justify-center gap-4 text-xs text-[#6b7280] font-bold">
          <a href="/" className="hover:text-[#111111]">Submitter Form</a>
          <span>•</span>
          <a href="/display/1" className="hover:text-[#111111]">Display Channel 1</a>
        </div>
      </div>
    </main>
  );
}
