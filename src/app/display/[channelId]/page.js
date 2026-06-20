'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { getYouTubeId } from '@/lib/youtube';

const MIN_SWITCH_VOTES = 10;
const VIEWER_SWITCH_PERCENT = 0.60;

export default function DisplayChannel() {
  const params = useParams();
  const channelId = params.channelId;

  const [activeMessage, setActiveMessage] = useState(null);
  const [upcoming, setUpcoming] = useState([]);
  const [viewerVotes, setViewerVotes] = useState({ upvotes: 0, downvotes: 0 });
  const [viewerSession, setViewerSession] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeViewers, setActiveViewers] = useState(0);
  const [viewerSnapshot, setViewerSnapshot] = useState(0);
  const [isVotingCooldown, setIsVotingCooldown] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  
  // Collapse sidebar stack state
  const [showStack, setShowStack] = useState(false);
  const [showLogs, setShowLogs] = useState(false);

  // Generate unique viewer session ID (acts as userId for presence deduplication)
  useEffect(() => {
    let session = localStorage.getItem('viewer_session');
    if (!session) {
      session = 'viewer_' + Math.random().toString(36).substring(2, 11);
      localStorage.setItem('viewer_session', session);
    }
    setViewerSession(session);
  }, []);

  const fetchChannelData = useCallback(async () => {
    if (!channelId || !viewerSession) return;
    try {
      const res = await fetch(`/api/channels?channel_id=${channelId}&viewer_id=${viewerSession}`);
      const data = await res.json();
      if (data.success) {
        setActiveMessage(data.active);
        setUpcoming(data.upcoming);
        setViewerVotes({ upvotes: data.viewerUpvotes, downvotes: data.viewerDownvotes });
        setViewerSnapshot(data.viewerSnapshot);
        setActiveViewers(data.activeViewers);
      }
    } catch (err) {
      console.error('Error fetching channel data:', err);
    } finally {
      setLoading(false);
    }
  }, [channelId, viewerSession]);

  useEffect(() => {
    fetchChannelData();
  }, [fetchChannelData]);

  // Poll for display updates every 1.2 seconds for snappy response
  useEffect(() => {
    const interval = setInterval(() => {
      fetchChannelData();
    }, 1200);
    return () => clearInterval(interval);
  }, [fetchChannelData]);

  // Send periodic heartbeat presence every 20 seconds to keep live count accurate
  useEffect(() => {
    if (!viewerSession || !channelId) return;
    const sendHeartbeat = async () => {
      try {
        await fetch('/api/heartbeat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: viewerSession,
            role: 'viewer',
            channelId: parseInt(channelId, 10)
          }),
        });
      } catch (err) {
        console.error('Error sending heartbeat:', err);
      }
    };
    sendHeartbeat();
    const interval = setInterval(sendHeartbeat, 20000);
    return () => clearInterval(interval);
  }, [viewerSession, channelId]);

  const handleViewerVote = async (voteType) => {
    if (!activeMessage || !viewerSession || isVotingCooldown) return;

    setIsVotingCooldown(true);
    setTimeout(() => setIsVotingCooldown(false), 2000); // 2s local cooldown

    try {
      const res = await fetch('/api/channels/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submissionId: activeMessage.id,
          channelId: parseInt(channelId, 10),
          viewerId: viewerSession,
          voteType,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setErrorMessage(data.error || 'Vote submission failed.');
        setTimeout(() => setErrorMessage(''), 3000);
      } else {
        fetchChannelData();
      }
    } catch (err) {
      console.error('Error recording viewer vote:', err);
    }
  };

  const getChannelName = (id) => {
    return `Channel ${id}`;
  };

  const requiredSwitchDownvotes = Math.max(MIN_SWITCH_VOTES, Math.floor(viewerSnapshot * VIEWER_SWITCH_PERCENT));
  const dislikesRemaining = Math.max(0, requiredSwitchDownvotes - viewerVotes.downvotes);
  
  // Progress calculations based on the frozen snapshot
  const dislikesProgressPercent = viewerSnapshot > 0 ? Math.min(100, Math.round((viewerVotes.downvotes / viewerSnapshot) * 100)) : 0;
  const targetThresholdPercent = Math.round(VIEWER_SWITCH_PERCENT * 100);

  // Auto-switch warnings
  const showSwitchWarning = viewerVotes.downvotes >= 3 || (viewerVotes.downvotes / viewerSnapshot) > 0.3;

  // YouTube checker
  const ytId = activeMessage ? getYouTubeId(activeMessage.content) : null;

  return (
    <main className="min-h-screen bg-[#fafafa] text-[#111111] flex flex-col relative overflow-hidden">
      
      {/* Header bar */}
      <header className="relative z-10 border-b border-[#eaeaea] bg-white/80 backdrop-blur-md px-4 sm:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-3 w-3 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
          </span>
          <div>
            <h1 className="text-lg font-bold tracking-tight">CHANNEL {channelId}</h1>
            <p className="text-xs text-[#6b7280] font-semibold uppercase tracking-wider">
              {getChannelName(channelId)} • {activeViewers} Viewers
            </p>
          </div>
        </div>

        {/* Header Action Nav */}
        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
          <button
            onClick={() => setShowStack(!showStack)}
            className="px-4 py-2 rounded-xl text-xs font-bold border border-[#eaeaea] bg-white hover:border-zinc-350 transition flex items-center gap-1.5"
          >
            {showStack ? 'Hide Queue' : 'Show Queue'} ({upcoming.length})
          </button>
          
          <div className="flex items-center gap-1 bg-[#fafafa] p-1 rounded-xl border border-[#eaeaea]">
            {['1', '2', '3'].map((ch) => (
              <a
                key={ch}
                href={`/display/${ch}`}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  channelId === ch
                    ? 'bg-[#111111] text-white'
                    : 'text-[#6b7280] hover:text-[#111111]'
                }`}
              >
                Ch {ch}
              </a>
            ))}
          </div>
        </div>
      </header>

      {/* Content grid */}
      <div className="flex-1 flex flex-col lg:flex-row relative z-10">
        
        {/* Main Display screen */}
        <div className="flex-1 flex flex-col items-center justify-center p-4 sm:p-8 lg:p-12">
          
          {errorMessage && (
            <div className="w-full max-w-3xl mb-6 p-4 rounded-xl text-xs border bg-rose-50 border-rose-100 text-rose-800 text-center font-bold">
              {errorMessage}
            </div>
          )}

          {loading ? (
            <div className="text-[#6b7280] text-sm animate-pulse mono-font">CONNECTING DISPLAY BROADCAST...</div>
          ) : activeMessage ? (
            <div className="w-full max-w-4xl space-y-8 flex flex-col justify-center h-full">
              
              {/* Projection Box */}
              <div className="relative group">
                <div className="absolute -inset-1 rounded-2xl bg-[#111111]/5 opacity-50 blur-xl transition duration-1000" />
                
                <div className="relative p-6 sm:p-10 bg-white border border-[#eaeaea] rounded-2xl shadow-sm space-y-6">
                  
                  {/* Card Header Info */}
                  <div className="flex items-center justify-between flex-wrap gap-2 border-b border-[#eaeaea] pb-4">
                    <span className="mono-font text-[10px] font-bold uppercase tracking-widest text-[#6b7280]">
                      Live Projection Node
                    </span>
                    {activeMessage.auto_approved === 1 ? (
                      <span className="mono-font text-[9px] font-bold px-2 py-0.5 rounded bg-amber-500/10 text-amber-700 border border-amber-500/20">
                        Bypassed Review (Audience Fallback)
                      </span>
                    ) : (
                      <span className="mono-font text-[9px] font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 border border-emerald-500/20">
                        Moderated & Verified
                      </span>
                    )}
                  </div>

                  {/* EMBED YOUTUBE IF VIDEO DETECTED */}
                  {ytId ? (
                    <div className="w-full aspect-video rounded-xl overflow-hidden border border-[#eaeaea] bg-black shadow-inner">
                      <iframe
                        src={`https://www.youtube.com/embed/${ytId}?autoplay=1&mute=0`}
                        title="YouTube video player"
                        frameBorder="0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                        className="w-full h-full"
                      />
                    </div>
                  ) : (
                    /* Standard text message layout */
                    <p className="text-2xl sm:text-4xl lg:text-5xl font-extrabold leading-tight text-[#111111] text-center lg:text-left py-8 break-words">
                      "{activeMessage.content}"
                    </p>
                  )}

                  {/* Card Footer Details */}
                  <div className="pt-4 border-t border-[#eaeaea] flex flex-wrap items-center justify-between gap-4 text-[10px] text-[#6b7280] font-bold uppercase tracking-wider">
                    <div>
                      <span>Active Moderators: {activeMessage.auto_approved === 1 ? 'N/A' : activeMessage.moderator_snapshot}</span>
                    </div>
                    <div>
                      <span>Active Viewers: {activeViewers}</span>
                    </div>
                    <span>Projected: {new Date(activeMessage.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
              </div>

              {/* Video Player Style Controls */}
              <div className="bg-white border border-[#eaeaea] rounded-2xl p-6 shadow-sm space-y-4">
                
                {/* Player Action Buttons */}
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 w-full sm:w-auto">
                    {/* Like Button */}
                    <button
                      onClick={() => handleViewerVote('upvote')}
                      disabled={isVotingCooldown}
                      className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-[#eaeaea] bg-white hover:bg-[#fafafa] text-[#111111] font-bold text-xs flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-30"
                    >
                      <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                        <path d="M12.5 8H19c1.1 0 2 .9 2 2 0 .26-.05.5-.14.73l-3.02 7.05C17.54 18.5 16.83 19 16 19H9c-1.1 0-2-.9-2-2V9c0-.55.22-1.05.59-1.41L14.17 1l1.06 1.06c.27.27.44.65.44 1.06l-.03.32L14.69 8H12.5zM1 9h4v10H1V9z"/>
                      </svg>
                      Like ({viewerVotes.upvotes})
                    </button>

                    {/* Dislike Button */}
                    <button
                      onClick={() => handleViewerVote('downvote')}
                      disabled={isVotingCooldown}
                      className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-[#111111] hover:bg-[#222] text-white font-bold text-xs flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-30"
                    >
                      <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                        <path d="M11.5 16H5c-1.1 0-2-.9-2-2 0-.26.05-.5.14-.73l3.02-7.05C6.46 5.5 7.17 5 8 5h7c1.1 0 2 .9 2 2v8c0 .55-.22 1.05-.59 1.41L9.83 23l-1.06-1.06c-.27-.27-.44-.65-.44-1.06l.03-.32L8.31 16h3.19zM23 15h-4V5h4v10z"/>
                      </svg>
                      Dislike ({viewerVotes.downvotes})
                    </button>
                  </div>

                  <button
                    onClick={() => setShowLogs(!showLogs)}
                    className="text-xs font-bold text-[#6b7280] hover:text-[#111111] transition"
                  >
                    {showLogs ? 'Hide Logs' : 'Show Logs'}
                  </button>
                </div>

                {/* Technical Info (Logs) shown only if showLogs is true */}
                {showLogs && (
                  <div className="pt-4 border-t border-[#eaeaea] space-y-4">
                    {/* Score and Progress Meter (Video Timeline Style) */}
                    <div className="space-y-2">
                      <div className="flex justify-between items-center text-[11px] font-bold uppercase tracking-wider text-[#6b7280]">
                        <span>Content Stream Timeline</span>
                        <span>Content Score: {viewerVotes.upvotes + viewerVotes.downvotes > 0 ? Math.round((viewerVotes.upvotes / (viewerVotes.upvotes + viewerVotes.downvotes)) * 100) : 100}%</span>
                      </div>
                      
                      {/* Seek Bar styled Progress Track */}
                      <div className="h-2 w-full bg-[#fafafa] rounded-full overflow-hidden relative border border-[#eaeaea]">
                        {/* Dislikes / Skip Progress */}
                        <div
                          className="h-full bg-[#111111] transition-all duration-300"
                          style={{ width: `${dislikesProgressPercent}%` }}
                        />
                        {/* Threshold marker */}
                        <div 
                          className="absolute top-0 bottom-0 w-0.5 bg-rose-500"
                          style={{ left: `${targetThresholdPercent}%` }}
                          title="Skip Threshold"
                        />
                      </div>
                      
                      <div className="flex justify-between text-[10px] font-semibold text-[#6b7280]">
                        <span>0%</span>
                        <span className="text-rose-500 font-bold">Skip Threshold ({targetThresholdPercent}%)</span>
                        <span>100%</span>
                      </div>
                    </div>

                    <div className="flex justify-between items-center text-[10px] text-[#6b7280] font-bold uppercase tracking-wider">
                      <span>Viewer Snapshot: {viewerSnapshot}</span>
                      {dislikesRemaining > 0 ? (
                        <span>Need {dislikesRemaining} dislikes of {viewerSnapshot} snapshot to skip</span>
                      ) : (
                        <span>Switch criteria met, cycling content</span>
                      )}
                    </div>

                    {showSwitchWarning && (
                      <div className="p-3 bg-amber-500/5 border border-amber-500/10 text-amber-800 rounded-xl text-xs text-center font-bold">
                        {dislikesRemaining > 0 ? (
                          <span>Skips requested. Needs {dislikesRemaining} more downvote(s) to cycle content.</span>
                        ) : (
                          <span>Switch requirements met. Changing to next message on next data sync.</span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

            </div>
          ) : (
            <div className="text-center space-y-4">
              <div className="text-[#6b7280] text-sm font-semibold">No content currently active on Channel {channelId}.</div>
              <p className="text-xs text-[#6b7280] max-w-sm mx-auto">
                Submitted messages need a majority approval vote from active online moderators to get projected here.
              </p>
              <div className="pt-4 flex justify-center gap-4">
                <a href="/" className="px-4 py-2 border border-[#eaeaea] bg-white text-xs font-bold text-[#111111] hover:border-zinc-350 rounded-xl transition">
                  Submit Content
                </a>
                <a href="/moderate" className="px-4 py-2 bg-[#111111] hover:bg-[#222] text-xs font-bold text-white rounded-xl transition">
                  Moderate Submissions
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Sidebar Stack (Next up) - COLLAPSIBLE DRAWER */}
        <div className={`border-t lg:border-t-0 lg:border-l border-[#eaeaea] bg-white transition-all duration-300 ${
          showStack ? 'w-full lg:w-80 p-8 flex flex-col justify-between' : 'w-0 h-0 p-0 overflow-hidden'
        }`}>
          {showStack && (
            <>
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xs font-extrabold uppercase tracking-widest text-[#6b7280]">Upcoming Stack</h2>
                    <p className="text-[10px] text-[#6b7280] mt-1">Approved queue waiting to be broadcast.</p>
                  </div>
                  <button 
                    onClick={() => setShowStack(false)}
                    className="text-xs text-[#6b7280] hover:text-[#111111] font-bold"
                  >
                    Close
                  </button>
                </div>

                {upcoming.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#6b7280] border border-dashed border-[#eaeaea] rounded-xl">
                    Queue is empty
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[60vh] overflow-y-auto">
                    {upcoming.map((msg, index) => {
                      const ytPreviewId = getYouTubeId(msg.content);
                      return (
                        <div
                          key={msg.id}
                          className="p-4 bg-[#fafafa] border border-[#eaeaea] rounded-xl space-y-2 hover:border-zinc-300 transition"
                        >
                          <div className="flex items-center justify-between text-[10px] font-bold text-[#6b7280] uppercase tracking-wider">
                            <span className="text-[#4f46e5]">Position #{index + 1}</span>
                            {msg.auto_approved === 1 && (
                              <span className="text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded">Auto</span>
                            )}
                          </div>
                          
                          {ytPreviewId ? (
                            <div className="flex gap-2.5 items-center">
                              <img
                                src={`https://img.youtube.com/vi/${ytPreviewId}/mqdefault.jpg`}
                                alt="YT preview"
                                className="w-16 h-10 object-cover rounded-md border border-[#eaeaea]"
                              />
                              <p className="text-xs text-[#6b7280] truncate max-w-[120px] font-medium">Video Link</p>
                            </div>
                          ) : (
                            <p className="text-xs text-[#111111] truncate font-medium">"{msg.content}"</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-8 border-t border-[#eaeaea] text-[10px] text-[#6b7280] space-y-1.5 font-medium leading-relaxed">
                <p>• Submitters upload messages or video links.</p>
                <p>• Online mods vote (60% majority) to approve.</p>
                <p>• Message is projected on its channel.</p>
                <p>• Viewers can downvote to skip early.</p>
              </div>
            </>
          )}
        </div>

      </div>
    </main>
  );
}
