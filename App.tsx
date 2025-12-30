
import React, { useState, useRef, useEffect } from 'react';
import { Camera, Upload, RotateCcw, MapPin, Loader2, Play, Volume2, Globe, AlertCircle, Share2, Check, History } from 'lucide-react';
import { AppState, LandmarkInfo } from './types';
import {
  analyzeImage,
  searchLandmark,
  generateNarration,
  decode,
  decodeAudioData
} from './services/gemini';

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [error, setError] = useState<string | null>(null);
  const [landmarkInfo, setLandmarkInfo] = useState<LandmarkInfo | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [showCopied, setShowCopied] = useState(false);
  const [isPastView, setIsPastView] = useState(false);
  const [imageLoadError, setImageLoadError] = useState(false);
  const [language, setLanguage] = useState<'en' | 'es'>('en');
  const [searchMode, setSearchMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [timeTravelMode, setTimeTravelMode] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  // Reset image load error when toggling views or reset
  useEffect(() => {
    if (!isPastView) {
      setImageLoadError(false);
    }
  }, [isPastView]);

  const handleScanClick = () => {
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setGpsCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          fileInputRef.current?.click();
        },
        (err) => {
          console.warn("Geolocation access failed:", err.message);
          setGpsCoords(null);
          fileInputRef.current?.click();
        },
        { timeout: 5000 }
      );
    } else {
      setGpsCoords(null);
      fileInputRef.current?.click();
    }
  };

  const handleUploadClick = () => {
    setGpsCoords(null);
    fileInputRef.current?.click();
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = (reader.result as string).split(',')[1];
        setPreviewUrl(reader.result as string);
        setImageLoadError(false);
        processImage(base64String, gpsCoords);
      };
      reader.readAsDataURL(file);
    }
  };

  const processImage = async (base64Image: string, coords: { lat: number; lng: number } | null) => {
    try {
      setError(null);
      setAppState(AppState.ANALYZING);

      const data = await analyzeImage(base64Image, coords, { timeTravelEnabled: timeTravelMode, language });
      const audioData = await generateNarration(data.narrationScript);
      
      setLandmarkInfo({
        ...data,
        audioData,
        imageUrl: `data:image/jpeg;base64,${base64Image}`
      });
      
      setAppState(AppState.RESULT);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Something went wrong in the timeline. Try again.");
      setAppState(AppState.ERROR);
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    try {
      setError(null);
      setAppState(AppState.ANALYZING);
      setPreviewUrl(null);

      const data = await searchLandmark(searchQuery.trim(), { timeTravelEnabled: timeTravelMode, language });
      const audioData = await generateNarration(data.narrationScript);

      setLandmarkInfo({
        ...data,
        audioData,
        imageUrl: undefined
      });

      setAppState(AppState.RESULT);
      setSearchQuery('');
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Something went wrong in the timeline. Try again.");
      setAppState(AppState.ERROR);
    }
  };

  const playNarration = async () => {
    if (!landmarkInfo?.audioData) return;
    
    if (isPlaying) {
      if (audioContextRef.current) {
        audioContextRef.current.close();
        audioContextRef.current = null;
        setIsPlaying(false);
      }
      return;
    }

    try {
      setIsPlaying(true);
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      audioContextRef.current = audioCtx;
      
      const audioBuffer = await decodeAudioData(
        decode(landmarkInfo.audioData),
        audioCtx,
        24000,
        1
      );
      
      const source = audioCtx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioCtx.destination);
      source.onended = () => {
        setIsPlaying(false);
        audioContextRef.current = null;
      };
      source.start();
    } catch (err) {
      console.error("Audio playback error:", err);
      setIsPlaying(false);
    }
  };

  const reset = () => {
    if (audioContextRef.current) audioContextRef.current.close();
    setAppState(AppState.IDLE);
    setLandmarkInfo(null);
    setPreviewUrl(null);
    setGpsCoords(null);
    setError(null);
    setIsPlaying(false);
    setIsPastView(false);
    setImageLoadError(false);
    setSearchMode(false);
    setSearchQuery('');
    setTimeTravelMode(false);
  };

  const trackAndOpen = (category: string, name: string, query: string) => {
    window.open(`https://www.google.com/search?q=${encodeURIComponent(query)}`, '_blank');
  };

  const copyToClipboard = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        setShowCopied(true);
        setTimeout(() => setShowCopied(false), 3000);
        return true;
      }
      throw new Error("Clipboard API unavailable");
    } catch (err) {
      try {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.position = "fixed";
        textArea.style.left = "-9999px";
        textArea.style.top = "0";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        const successful = document.execCommand('copy');
        document.body.removeChild(textArea);
        if (successful) {
          setShowCopied(true);
          setTimeout(() => setShowCopied(false), 3000);
          return true;
        }
      } catch (fallbackErr) {
        console.error("Clipboard strategy failed:", fallbackErr);
      }
    }
    return false;
  };

  const handleShare = async () => {
    if (!landmarkInfo) return;
    const shareText = `📍 Discovered ${landmarkInfo.name} in ${landmarkInfo.location}! 🏛️ ${landmarkInfo.past.split('.')[0]}. 🍽️ Local eat: ${landmarkInfo.restaurants[0]?.name}. Discover your city with #TravelLens`;
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Travel Lens Discovery',
          text: shareText,
          url: window.location.href
        });
      } catch (err) {
        const success = await copyToClipboard(shareText);
        if (success) alert('Trip Itinerary copied to clipboard! 📋');
      }
    } else {
      const success = await copyToClipboard(shareText);
      if (success) alert('Trip Itinerary copied to clipboard! 📋');
    }
  };

  const handleToggleTimeTravel = () => {
    console.log('Toggle clicked, new state:', !isPastView);
    setIsPastView(!isPastView);
  };

  // Determine current image source and aesthetic logic
  const hasHistoricalImage = landmarkInfo?.referenceImageUrls && landmarkInfo.referenceImageUrls.length > 0;
  const useHistoricalSource = isPastView && hasHistoricalImage && !imageLoadError;
  const currentImageSrc = useHistoricalSource ? landmarkInfo!.referenceImageUrls[0] : landmarkInfo?.imageUrl;
  
  // A aesthetic filter that triggers if we're in 'Past View' AND using the fallback (modern) image
  const isUsingAestheticFallback = isPastView && (!hasHistoricalImage || imageLoadError);

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
      {showCopied && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-[100] bg-blue-600 text-white px-6 py-3 rounded-full shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-top-4 duration-300">
          <Check className="w-5 h-5" />
          <span className="font-bold uppercase text-xs tracking-widest">Copied to Clipboard!</span>
        </div>
      )}

      <header className="fixed top-0 w-full p-6 flex items-center justify-between z-50">
        <div className="flex items-center gap-2">
          <div className="bg-blue-600 p-2 rounded-lg shadow-lg shadow-blue-600/30">
            <Camera className="text-white w-6 h-6" />
          </div>
          <h1 className="text-xl font-black tracking-tighter text-white uppercase italic">Travel Lens</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setLanguage(l => l === 'en' ? 'es' : 'en')}
            className="text-xs px-2 py-1 rounded bg-white/10 text-white font-bold hover:bg-white/20 transition"
          >
            {language === 'en' ? 'EN' : 'ES'}
          </button>
          {appState !== AppState.IDLE && (
            <button
              onClick={reset}
              className="p-2 bg-slate-800/50 backdrop-blur rounded-full hover:bg-slate-700 transition text-slate-400 border border-slate-700"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
          )}
        </div>
      </header>

      <main className="w-full max-w-5xl relative">
        {appState === AppState.IDLE && (
          <div className="text-center space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-700 max-w-2xl mx-auto">
            <div className="space-y-6">
              <h2 className="text-6xl md:text-7xl font-black text-white tracking-tighter leading-none uppercase italic">
                Snap. <br/><span className="text-blue-500">Travel.</span> <br/>Repeat.
              </h2>
              <p className="text-slate-400 text-xl font-light max-w-lg mx-auto leading-relaxed">
                The ultimate companion for the curious traveler. History, dining, and planning in one flash.
              </p>
            </div>

            <button
              onClick={() => setTimeTravelMode(t => !t)}
              className={`px-4 py-2 rounded-full text-sm font-bold transition-all ${timeTravelMode ? 'bg-amber-500 text-white shadow-lg shadow-amber-500/30' : 'bg-white/10 text-white/70 hover:bg-white/20'}`}
            >
              {timeTravelMode ? '⏳ Time Travel ON' : '⏳ Time Travel'}
            </button>

            {!searchMode ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
                <button
                  onClick={handleScanClick}
                  className="flex flex-col items-center justify-center gap-6 p-10 bg-slate-900 border border-slate-800 rounded-3xl hover:border-blue-500/50 hover:bg-slate-800/50 transition-all group shadow-2xl"
                >
                  <div className="w-20 h-20 bg-blue-600/10 rounded-full flex items-center justify-center group-hover:scale-110 transition duration-500">
                    <Camera className="w-10 h-10 text-blue-500" />
                  </div>
                  <p className="text-white font-black uppercase tracking-[0.2em] text-sm">Scan Landmark</p>
                </button>

                <button
                  onClick={handleUploadClick}
                  className="flex flex-col items-center justify-center gap-6 p-10 bg-slate-900 border border-slate-800 rounded-3xl hover:border-slate-600 transition-all group shadow-2xl"
                >
                  <div className="w-20 h-20 bg-slate-800 rounded-full flex items-center justify-center group-hover:scale-110 transition duration-500">
                    <Upload className="w-10 h-10 text-slate-400" />
                  </div>
                  <p className="text-white font-black uppercase tracking-[0.2em] text-sm">Upload Photo</p>
                </button>
              </div>
            ) : (
              <div className="pt-4 space-y-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                    placeholder="Enter landmark name (e.g., Eiffel Tower)"
                    className="flex-1 px-6 py-4 bg-slate-900 border border-slate-700 rounded-full text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition"
                  />
                  <button
                    onClick={handleSearch}
                    disabled={!searchQuery.trim()}
                    className="px-8 py-4 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:cursor-not-allowed text-white rounded-full font-black uppercase tracking-widest text-xs transition-all shadow-lg"
                  >
                    Teleport
                  </button>
                </div>
              </div>
            )}

            <button
              onClick={() => setSearchMode(!searchMode)}
              className="text-slate-400 hover:text-white text-sm font-medium transition mt-4"
            >
              {searchMode ? '← Back to Camera' : '🔮 Or teleport to any landmark...'}
            </button>

            <input type="file" accept="image/*" className="hidden" ref={fileInputRef} onChange={handleFileUpload} />
          </div>
        )}

        {appState === AppState.ANALYZING && (
          <div className="flex flex-col items-center justify-center space-y-8 animate-in fade-in duration-500 max-w-2xl mx-auto">
            <div className="relative w-full aspect-video rounded-3xl overflow-hidden shadow-2xl bg-slate-900 border border-slate-800">
              {previewUrl && <img src={previewUrl} className="w-full h-full object-cover opacity-50" alt="Analyzing..." />}
              <div className="scanner-line"></div>
              <div className="absolute inset-0 flex items-center justify-center bg-black/50 backdrop-blur-md text-center">
                <div className="flex flex-col items-center gap-6 px-6">
                  <Loader2 className="w-16 h-16 text-blue-500 animate-spin" />
                  <p className="text-2xl font-black text-white tracking-[0.2em] uppercase italic">Calculating Itinerary...</p>
                  <div className="space-y-1">
                    <p className="text-slate-400 font-medium">Solving visual cues with Sherlock AI...</p>
                    {gpsCoords && (
                      <p className="text-blue-400 text-xs font-black uppercase tracking-widest animate-pulse">
                        📍 GPS Engaged
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {appState === AppState.RESULT && landmarkInfo && (
          <div className="animate-in fade-in slide-in-from-bottom-8 duration-700 space-y-12 pb-40">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
              <div className="relative rounded-[2rem] overflow-hidden shadow-2xl border border-slate-800 bg-slate-900 aspect-video lg:aspect-square group">
                {/* 
                   Robust Image Display: 
                   1. Tries to use historical source if selected and available.
                   2. Snaps back to modern source on load error.
                   3. Applies instant Sepia aesthetic if using the modern source in 'Past' mode.
                */}
                <img 
                  src={currentImageSrc} 
                  onError={() => {
                    console.warn("Historical image failed to load, switching to aesthetic fallback.");
                    setImageLoadError(true);
                  }}
                  className={`absolute inset-0 w-full h-full object-cover transition-all duration-700 ease-in-out ${
                    isUsingAestheticFallback 
                      ? 'sepia brightness-90 contrast-125 grayscale-[0.5]' 
                      : 'opacity-100'
                  }`} 
                  alt={isPastView ? "Historical Discovery" : "Present View"} 
                />
                
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent"></div>
                
                {isPastView && (
                  <div className="absolute top-6 left-6 bg-amber-600/90 backdrop-blur-sm text-white px-3 py-1 rounded-md font-black text-[10px] tracking-tighter uppercase z-30 animate-in fade-in zoom-in duration-300">
                    ⏳ 1900s ARCHIVE
                  </div>
                )}

                <button
                  onClick={handleToggleTimeTravel}
                  className={`absolute top-6 right-6 backdrop-blur-md border border-white/20 px-4 py-2 rounded-full flex items-center gap-2 text-white font-black text-[10px] tracking-widest uppercase shadow-2xl transition-all z-50 cursor-pointer group-hover:scale-105 active:scale-95 ${
                    isPastView ? 'bg-amber-600/80 hover:bg-amber-700' : 'bg-slate-900/80 hover:bg-blue-600'
                  }`}
                >
                  <History className="w-3 h-3" />
                  {isPastView ? '🔄 Back to Present' : '⏳ See the Past'}
                </button>

                {isPastView && (!hasHistoricalImage || imageLoadError) && (
                  <a
                    href={`https://www.google.com/search?q=${encodeURIComponent(
                      `"${landmarkInfo.name}" "${landmarkInfo.location}" construction history before after site old photo`
                    )}&tbm=isch`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="absolute bottom-24 left-1/2 -translate-x-1/2 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-sm font-bold flex items-center gap-2 shadow-lg z-20 transition-all animate-in fade-in zoom-in duration-300"
                  >
                    🔍 See This Site's History
                  </a>
                )}

                <div className="absolute bottom-0 left-0 right-0 p-10 z-10">
                  <h3 className="text-5xl font-black text-white uppercase italic tracking-tighter drop-shadow-2xl mb-2">{landmarkInfo.name}</h3>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-5 h-5 text-blue-500" />
                    <p className="text-blue-400 font-black text-sm tracking-[0.1em] uppercase">{landmarkInfo.location}</p>
                    {gpsCoords && (
                      <span className="ml-2 text-[10px] bg-blue-600/20 text-blue-400 px-2 py-0.5 rounded-full font-black uppercase tracking-tighter">
                        Verified
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-8 flex flex-col h-full">
                <div className="bg-slate-900/50 backdrop-blur-xl border border-slate-800 rounded-[2rem] p-10 shadow-2xl">
                  <div className="flex items-center gap-6 mb-8">
                    <button 
                      onClick={playNarration}
                      className={`p-6 rounded-full transition-all transform active:scale-95 ${
                        isPlaying ? 'bg-red-500 shadow-xl shadow-red-500/20' : 'bg-blue-600 shadow-xl shadow-blue-500/30 hover:bg-blue-500 hover:scale-105'
                      }`}
                    >
                      {isPlaying ? <Volume2 className="w-8 h-8 text-white" /> : <Play className="w-8 h-8 text-white fill-current" />}
                    </button>
                    <div>
                      <p className="text-slate-500 text-[10px] font-black uppercase tracking-[0.4em] mb-2">Local Audio</p>
                      <p className="text-white text-xl font-black tracking-tight uppercase italic">{isPlaying ? "Insider Speaking..." : "Hear The Secrets"}</p>
                    </div>
                  </div>
                  
                  <div className="bg-blue-600/5 p-8 rounded-2xl border border-blue-500/10">
                    <p className="text-blue-400 text-[10px] font-black uppercase tracking-[0.4em] mb-3">Insider Secret</p>
                    <p className="text-slate-200 italic font-light text-lg leading-relaxed">"{landmarkInfo.funFact}"</p>
                  </div>
                </div>

                <div className="bg-slate-900/40 p-10 rounded-[2rem] border border-slate-800 shadow-lg relative flex-grow flex flex-col">
                   <div className="flex items-center gap-3 mb-6">
                      <span className="text-2xl">🗺️</span>
                      <h4 className="text-white font-black uppercase tracking-widest italic">Local's Perfect Day</h4>
                   </div>
                   <p className="text-slate-300 leading-relaxed text-lg font-light mb-10 flex-grow">
                     {landmarkInfo.miniItinerary}
                   </p>
                   
                   <div className="mt-auto space-y-4">
                     <button 
                      onClick={() => trackAndOpen('Tickets', landmarkInfo.name, landmarkInfo.ticketSearchQuery)}
                      className="w-full inline-flex items-center justify-center gap-4 px-8 py-4 bg-slate-800 hover:bg-slate-700 text-white rounded-full font-black uppercase tracking-widest text-xs transition-all border border-slate-700 shadow-lg"
                     >
                       Visit Website <Globe className="w-4 h-4" />
                     </button>
                     
                     <button 
                        onClick={handleShare}
                        className="w-full inline-flex items-center justify-center gap-4 px-8 py-5 bg-blue-600 hover:bg-blue-500 text-white rounded-full font-black uppercase tracking-[0.2em] text-sm transition-all shadow-2xl shadow-blue-600/40 active:scale-95"
                      >
                        📤 SHARE / COPY TRIP
                      </button>
                   </div>
                </div>
              </div>
            </div>

            {landmarkInfo.sources.length > 0 && (
              <div className="bg-slate-900/20 p-6 rounded-3xl border border-slate-800/50">
                <p className="text-slate-500 text-[10px] font-black uppercase tracking-widest mb-4 px-2">Data Grounding:</p>
                <div className="flex flex-wrap gap-4">
                  {landmarkInfo.sources.map((source, idx) => (
                    <a 
                      key={idx} 
                      href={source.uri} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-2 bg-slate-900 px-4 py-2 rounded-full border border-slate-800"
                    >
                      <Globe className="w-3 h-3" /> {source.title}
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-slate-900/50 backdrop-blur border-l-4 border-amber-500 border border-slate-800 p-10 rounded-[2rem] shadow-xl hover:translate-y-[-4px] transition-all duration-300">
                <div className="flex items-center justify-between mb-6">
                  <h4 className="text-amber-500 font-black uppercase tracking-[0.4em] text-xs italic">The Scandalous Past</h4>
                  <RotateCcw className="w-5 h-5 text-amber-500/30" />
                </div>
                <p className="text-slate-200 leading-relaxed font-light text-xl">{landmarkInfo.past}</p>
              </div>

              <div className="bg-slate-900/50 backdrop-blur border-l-4 border-blue-500 border border-slate-800 p-10 rounded-[2rem] shadow-xl hover:translate-y-[-4px] transition-all duration-300">
                <div className="flex items-center justify-between mb-6">
                  <h4 className="text-blue-500 font-black uppercase tracking-[0.4em] text-xs italic">Local Vibe Today</h4>
                  <MapPin className="w-5 h-5 text-blue-500/30" />
                </div>
                <p className="text-slate-200 leading-relaxed font-light text-xl">{landmarkInfo.present}</p>
              </div>

              <div className="bg-slate-900/50 backdrop-blur border-l-4 border-emerald-500 border border-slate-800 p-10 rounded-[2rem] shadow-xl hover:translate-y-[-4px] transition-all duration-300">
                <div className="flex items-center justify-between mb-6">
                  <h4 className="text-emerald-500 font-black uppercase tracking-[0.4em] text-xs italic">Future Plans</h4>
                  <Globe className="w-5 h-5 text-emerald-500/30" />
                </div>
                <p className="text-slate-200 leading-relaxed font-light text-xl">{landmarkInfo.future}</p>
              </div>
            </div>

            <div className="space-y-10 pt-10">
              <div className="flex items-center gap-4 px-2">
                 <h3 className="text-3xl font-black text-white uppercase italic tracking-widest">Plan Your Attack</h3>
                 <div className="h-px flex-1 bg-slate-800"></div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                <div className="space-y-6">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">🍽️</span>
                    <h4 className="text-white font-black uppercase tracking-[0.2em] text-sm">Eat Like A Local</h4>
                  </div>
                  <div className="space-y-4">
                    {landmarkInfo.restaurants.map((rest, i) => (
                      <div key={i} className="bg-slate-900/60 p-6 rounded-3xl border border-slate-800 flex items-center justify-between gap-6 group hover:border-slate-600 transition">
                        <div className="flex-1">
                          <p className="text-white font-bold text-lg mb-1">{rest.name}</p>
                          <p className="text-slate-400 text-sm font-light leading-snug">{rest.description}</p>
                        </div>
                        <button 
                          onClick={() => trackAndOpen('Food', rest.name, rest.searchQuery)}
                          className="px-6 py-2 bg-slate-800 hover:bg-blue-600 text-white text-[10px] font-black uppercase tracking-widest rounded-full transition-all"
                        >
                          Find
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-10">
                  <div className="space-y-6">
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">🏨</span>
                      <h4 className="text-white font-black uppercase tracking-[0.2em] text-sm">Insider Stays</h4>
                    </div>
                    <div className="space-y-4">
                      {landmarkInfo.hotels.map((hotel, i) => (
                        <div key={i} className="bg-slate-900/60 p-6 rounded-3xl border border-slate-800 flex items-center justify-between gap-6 group hover:border-slate-600 transition">
                          <div className="flex-1">
                            <p className="text-white font-bold text-lg mb-1">{hotel.name}</p>
                            <p className="text-slate-400 text-sm font-light leading-snug">{hotel.description}</p>
                          </div>
                          <button 
                            onClick={() => trackAndOpen('Hotel', hotel.name, hotel.searchQuery)}
                            className="px-6 py-2 bg-slate-800 hover:bg-blue-600 text-white text-[10px] font-black uppercase tracking-widest rounded-full transition-all"
                          >
                            Book
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-6">
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">📍</span>
                      <h4 className="text-white font-black uppercase tracking-[0.2em] text-sm">Hidden Gems Nearby</h4>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {landmarkInfo.nearbyAttractions.map((attr, i) => (
                        <div key={i} className="bg-slate-900/40 p-6 rounded-3xl border border-slate-800">
                           <p className="text-white font-bold mb-1">{attr.name}</p>
                           <p className="text-slate-400 text-xs font-light">{attr.description}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-8 pt-10">
              <div className="flex items-center justify-between px-2">
                <h4 className="text-white font-black uppercase italic tracking-widest">Historical Archive</h4>
                <button 
                  onClick={() => trackAndOpen('Gallery', landmarkInfo.name, landmarkInfo.googleImagesUrl)}
                  className="text-blue-500 text-xs font-black uppercase tracking-widest hover:underline flex items-center gap-2"
                >
                  Full Archive <Globe className="w-3 h-3" />
                </button>
              </div>
              
              <div className="relative min-h-[200px] space-y-8">
                {landmarkInfo.referenceImageUrls && landmarkInfo.referenceImageUrls.length > 0 && (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {landmarkInfo.referenceImageUrls.map((url, i) => (
                      <div 
                        key={i} 
                        className="aspect-square rounded-3xl overflow-hidden border border-slate-800 bg-slate-900 shadow-xl group cursor-pointer"
                        onClick={() => {
                          setIsPastView(true);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      >
                        <img 
                          src={url} 
                          className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-700 hover:scale-110" 
                          alt={`${landmarkInfo.name} reference ${i}`}
                          onError={(e) => { 
                            const target = e.currentTarget as HTMLImageElement;
                            if (target.parentElement) target.parentElement.style.display = 'none';
                          }}
                        />
                      </div>
                    ))}
                  </div>
                )}

                <div className="bg-slate-900/30 border border-dashed border-slate-800 rounded-[2rem] p-16 text-center">
                  <p className="text-slate-500 text-lg font-light italic mb-6">Source archives verified by AI Search Grounding.</p>
                  <button 
                    onClick={() => trackAndOpen('Archive', landmarkInfo.name, landmarkInfo.googleImagesUrl)}
                    className="inline-flex items-center gap-4 px-12 py-5 bg-slate-800 hover:bg-slate-700 text-white rounded-full font-black uppercase tracking-widest text-xs transition-colors shadow-lg border border-slate-700"
                  >
                    Open Google Records <Globe className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {appState === AppState.ERROR && (
          <div className="text-center p-16 bg-slate-900 border border-red-500/30 rounded-[3rem] space-y-8 max-w-lg mx-auto shadow-2xl">
            <div className="w-20 h-20 bg-red-500/10 rounded-full flex items-center justify-center mx-auto shadow-inner">
              <AlertCircle className="w-10 h-10 text-red-500" />
            </div>
            <div className="space-y-4">
              <h3 className="text-2xl font-black text-white uppercase tracking-widest italic">Signal Lost</h3>
              <p className="text-slate-400 font-light leading-relaxed text-lg">{error}</p>
            </div>
            <button onClick={reset} className="px-12 py-5 bg-slate-800 hover:bg-slate-700 text-white rounded-full font-black uppercase tracking-[0.2em] text-xs transition-all shadow-xl active:scale-95">
              Re-Scan Timeline
            </button>
          </div>
        )}
      </main>

      <footer className="fixed bottom-6 text-slate-800 text-[10px] uppercase tracking-[0.6em] font-black pointer-events-none select-none">
        TRAVEL LENS • VERIFIED SEARCH V6.0
      </footer>
    </div>
  );
};

export default App;
