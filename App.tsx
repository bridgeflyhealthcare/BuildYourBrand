import React, { useState, useRef, useEffect } from 'react';
import { Upload, RefreshCw, Wand2, PlusCircle, Search, Eraser, Globe, Home, Share2, Download, Video, Image as ImageIcon, FileText, User as UserIcon, Check, X, Edit, Layers, Palette, Facebook, Instagram, Twitter, Moon, Sun, ChevronDown, ChevronUp, Grid, List, Type, PenLine } from 'lucide-react';
import { 
  BrandProfile, 
  BrandOffering, 
  PromoPackage, 
  Variations, 
  AppState,
  ImageInput,
  HistoryItem,
  Theme
} from './types';
import { 
  analyzeBrandFromUrl, 
  analyzeBrandFromTopic, 
  generatePosterImage,
  generateFlyerImage,
  generateFlyerCopy, 
  generatePromotionalVideo, 
  generatePosterConcepts,
  generateFlyerConcepts,
  refineFlyerCopy,
  analyzeImageForBrand
} from './geminiService';
import { LOADING_MESSAGES, COLOR_PALETTES } from './constants';

const POSTER_STYLES = ["Modern", "Minimalist", "Vintage", "Vibrant", "Cyberpunk", "Corporate", "Hand-drawn", "Luxury", "Cinematic"];
const FLYER_STYLES = ["Corporate", "Event", "Minimalist", "Bold", "Vibrant", "Retail", "Luxury", "Geometric", "Organic"];
const LANGUAGES = ["English", "Hindi", "Hinglish", "Spanish", "French", "German", "Japanese"];
const ASPECT_RATIOS = ["1:1", "16:9", "9:16"] as const;
const FLYER_ASPECT_RATIOS = ["3:4", "9:16", "1:1"] as const;

const App: React.FC = () => {
  // --- SYSTEM STATE ---
  const [theme, setTheme] = useState<Theme>('dark');
  
  // --- CORE GENERATION STATE ---
  const [status, setStatus] = useState<AppState>('idle');
  const [loadingMessage, setLoadingMessage] = useState<string>('');
  const [brandProfile, setBrandProfile] = useState<BrandProfile | null>(null);
  const [selectedOffering, setSelectedOffering] = useState<BrandOffering | undefined>(undefined);
  const [language, setLanguage] = useState<string>('English');

  // --- ASSET INPUTS ---
  const [primaryLogo, setPrimaryLogo] = useState<ImageInput | undefined>(undefined);
  const [secondaryLogo, setSecondaryLogo] = useState<ImageInput | undefined>(undefined);
  const [logoPosition, setLogoPosition] = useState<string>('Top Right');
  const [ownerImage, setOwnerImage] = useState<ImageInput | undefined>(undefined);
  const [consultantImages, setConsultantImages] = useState<ImageInput[]>([]);
  const [inputUrl, setInputUrl] = useState('');
  const [inputTopic, setInputTopic] = useState('');
  const [inputMode, setInputMode] = useState<'url' | 'topic'>('url');
  const [showPreUploads, setShowPreUploads] = useState(false);

  // --- REFINEMENT ---
  const [posterStyle, setPosterStyle] = useState<string>('Modern');
  const [flyerStyle, setFlyerStyle] = useState<string>('Corporate');
  const [posterInstruction, setPosterInstruction] = useState('');
  const [posterNegativePrompt, setPosterNegativePrompt] = useState('');
  const [customOverlayText, setCustomOverlayText] = useState('');
  const [posterQuality, setPosterQuality] = useState<'1K' | '2K' | '4K'>('1K');
  const [selectedPalette, setSelectedPalette] = useState<string>('Brand Colors');
  const [selectedTypography, setSelectedTypography] = useState<string>('Modern Sans');
  const [textPosition, setTextPosition] = useState<string>('Center');
  const [textStyle, setTextStyle] = useState<string>('Minimal');
  const [imageFilter, setImageFilter] = useState<string>('None');
  const [posterAspectRatio, setPosterAspectRatio] = useState<'1:1' | '16:9' | '9:16'>('1:1');
  const [flyerAspectRatio, setFlyerAspectRatio] = useState<'3:4' | '9:16' | '1:1'>('3:4');
  const [culturalContext, setCulturalContext] = useState('');

  // Text Edit States
  const [posterTextMode, setPosterTextMode] = useState<'add' | 'remove' | 'replace'>('add');
  const [posterEditValue1, setPosterEditValue1] = useState('');
  const [posterEditValue2, setPosterEditValue2] = useState('');
  const [flyerTextMode, setFlyerTextMode] = useState<'add' | 'remove' | 'replace'>('add');
  const [flyerEditValue1, setFlyerEditValue1] = useState('');
  const [flyerEditValue2, setFlyerEditValue2] = useState('');

  // --- COPY CORRECTION STATE ---
  const [copyInstruction, setCopyInstruction] = useState('');
  const [isRefiningCopy, setIsRefiningCopy] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');

  // --- RESULTS ---
  const [promoPackage, setPromoPackage] = useState<PromoPackage>({
    poster: { type: 'image', status: 'pending', promptUsed: '' },
    flyer: { type: 'image', status: 'pending', promptUsed: '' },
    video: { type: 'video', status: 'pending', promptUsed: '' },
    flyerCopy: { type: 'text', status: 'pending', promptUsed: '' }
  });
  const [variations, setVariations] = useState<Variations>({ poster: [], flyer: [], copy: [], video: [] });
  const [isGeneratingMorePosters, setIsGeneratingMorePosters] = useState(false);
  const [isGeneratingMoreFlyers, setIsGeneratingMoreFlyers] = useState(false);
  const [posterGallery, setPosterGallery] = useState<any[]>([]); 
  const [flyerGallery, setFlyerGallery] = useState<any[]>([]);

  // --- HISTORY ---
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const currentSessionId = useRef<string>(Date.now().toString());

  // --- PERSISTENCE & INITIALIZATION ---
  useEffect(() => {
    const storedHistory = localStorage.getItem('pg_history');
    if (storedHistory) setHistory(JSON.parse(storedHistory));

    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
       setTheme('dark');
    }
  }, []);

  useEffect(() => { localStorage.setItem('pg_history', JSON.stringify(history)); }, [history]);
  useEffect(() => {
      document.body.className = theme === 'dark' ? 'bg-slate-900 text-slate-50' : 'bg-slate-50 text-slate-900';
  }, [theme]);

  // --- UTILITIES ---
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, setter: (img: ImageInput) => void) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onloadend = () => {
        setter({ mimeType: file.type, data: (reader.result as string).split(',')[1] });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleConsultantUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      if (consultantImages.length >= 3) { alert("Max 3 consultants allowed"); return; }
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onloadend = () => {
        setConsultantImages([...consultantImages, { mimeType: file.type, data: (reader.result as string).split(',')[1] }]);
      };
      reader.readAsDataURL(file);
    }
  };

  const saveToHistory = () => {
    if (!brandProfile) return;
    const newItem: HistoryItem = {
      id: currentSessionId.current,
      timestamp: Date.now(),
      brandProfile,
      selectedOffering,
      assets: promoPackage,
      variations: variations
    };
    
    setHistory(prev => {
       const existingIndex = prev.findIndex(item => item.id === newItem.id);
       if (existingIndex >= 0) {
         const newHistory = [...prev];
         newHistory[existingIndex] = newItem;
         return newHistory;
       }
       return [newItem, ...prev];
    });
  };

  // --- ACTION HANDLERS ---

  const startAnalysis = async () => {
    setStatus('analyzing');
    setLoadingMessage(LOADING_MESSAGES[0]);
    try {
      let profile: BrandProfile;
      if (inputMode === 'url') {
        profile = await analyzeBrandFromUrl(inputUrl);
      } else {
        profile = await analyzeBrandFromTopic(inputTopic);
      }
      setBrandProfile(profile);
      setStatus('selecting_strategy');
    } catch (error) {
      console.error(error);
      setStatus('error');
    }
  };

  const handleGenerateCampaign = async () => {
    if (!brandProfile) return;

    setStatus('generating');
    setLoadingMessage(LOADING_MESSAGES[1]);

    try {
        const [posterRes, copyRes] = await Promise.all([
            generatePosterImage(
                brandProfile, 
                posterStyle, 
                posterInstruction, 
                undefined, 
                primaryLogo, 
                posterQuality, 
                logoPosition, 
                selectedOffering, 
                false, 
                customOverlayText, 
                selectedPalette, 
                selectedTypography, 
                posterNegativePrompt, 
                { textPosition, textStyle, imageFilter },
                secondaryLogo, 
                ownerImage, 
                consultantImages,
                posterAspectRatio,
                culturalContext
            ),
            generateFlyerCopy(brandProfile, "", selectedOffering, language)
        ]);

        setPromoPackage(prev => ({
            ...prev,
            poster: { type: 'image', status: 'completed', url: posterRes.url, promptUsed: posterRes.prompt },
            flyerCopy: { type: 'text', status: 'completed', content: JSON.stringify(copyRes), promptUsed: '' }
        }));
        
        setStatus('complete');
        saveToHistory();

        // Generate Flyer Visual in background
        generateFlyerImage(
            brandProfile, 
            flyerStyle, 
            "", 
            undefined, 
            primaryLogo, 
            logoPosition, 
            selectedOffering, 
            secondaryLogo, 
            false, 
            ownerImage, 
            consultantImages,
            flyerAspectRatio,
            culturalContext
        ).then(res => {
            setPromoPackage(prev => ({ ...prev, flyer: { type: 'image', status: 'completed', url: res.url, promptUsed: res.prompt }}));
            saveToHistory();
        });
        
    } catch (e) {
        console.error(e);
        setStatus('error');
    }
  };

  const handleManualGenerateVideo = async () => {
      if (!brandProfile) return;
      setPromoPackage(prev => ({ ...prev, video: { ...prev.video, status: 'generating' } }));
      try {
          const res = await generatePromotionalVideo(brandProfile, undefined, '16:9', selectedOffering);
          setPromoPackage(prev => ({
             ...prev,
             video: { type: 'video', status: 'completed', url: res.uri, content: res.script, promptUsed: res.prompt }
          }));
          saveToHistory();
      } catch (e) {
          setPromoPackage(prev => ({ ...prev, video: { ...prev.video, status: 'failed' } }));
      }
  };

  const handleGetPosterVariations = async () => {
     if (!brandProfile) return;
     setIsGeneratingMorePosters(true);
     
     // Generate 2 variations
     const concepts = await generatePosterConcepts(brandProfile, selectedOffering, language, 2);
     const newVariations = await Promise.all(concepts.map(c => 
         generatePosterImage(brandProfile, posterStyle, c.visual, undefined, primaryLogo, '1K', logoPosition, selectedOffering, true, c.slogan, selectedPalette, selectedTypography, undefined, undefined, secondaryLogo, undefined, undefined, posterAspectRatio, culturalContext)
     ));
     
     setPosterGallery(prev => [...prev, ...newVariations.map((v, i) => ({ url: v.url, slogan: concepts[i].slogan }))]);
     setIsGeneratingMorePosters(false);
     saveToHistory();
  };

  const handleGetFlyerVariations = async () => {
     if (!brandProfile) return;
     setIsGeneratingMoreFlyers(true);
     
     // Generate 2 variations
     const concepts = await generateFlyerConcepts(brandProfile, selectedOffering, language, 2);
     const newVariations = await Promise.all(concepts.map(c => 
         generateFlyerImage(brandProfile, flyerStyle, c.visual, undefined, primaryLogo, logoPosition, selectedOffering, secondaryLogo, true, ownerImage, consultantImages, flyerAspectRatio, culturalContext)
     ));
     
     setFlyerGallery(prev => [...prev, ...newVariations.map((v, i) => ({ url: v.url, slogan: concepts[i].slogan }))]);
     setIsGeneratingMoreFlyers(false);
     saveToHistory();
  };

  // --- REFINEMENT HANDLERS ---
  const handleRefinePoster = async () => {
     if (!brandProfile) return;
     const res = await generatePosterImage(
        brandProfile, 
        posterStyle, 
        posterInstruction, 
        undefined, 
        primaryLogo, 
        posterQuality, 
        logoPosition, 
        selectedOffering, 
        false, 
        customOverlayText, 
        selectedPalette, 
        selectedTypography, 
        posterNegativePrompt, 
        { textPosition, textStyle, imageFilter },
        secondaryLogo, 
        ownerImage, 
        consultantImages,
        posterAspectRatio,
        culturalContext
     );
     setPromoPackage(prev => ({
         ...prev,
         poster: { ...prev.poster, url: res.url, promptUsed: res.prompt }
     }));
     saveToHistory();
  };

  const handleTextEditPoster = async () => {
      let instruction = "";
      if (posterTextMode === 'add') instruction = `Add the text: "${posterEditValue1}"`;
      if (posterTextMode === 'remove') instruction = `Remove the text: "${posterEditValue1}"`;
      if (posterTextMode === 'replace') instruction = `Replace the text "${posterEditValue1}" with "${posterEditValue2}"`;
      
      setPosterInstruction(prev => prev ? `${prev}. ${instruction}` : instruction);
      // Trigger regeneration with new instruction embedded
      if (!brandProfile) return;
      const res = await generatePosterImage(
        brandProfile, posterStyle, `${posterInstruction} ${instruction}`, undefined, primaryLogo, posterQuality, logoPosition, selectedOffering, false, customOverlayText, selectedPalette, selectedTypography, posterNegativePrompt, { textPosition, textStyle, imageFilter }, secondaryLogo, ownerImage, consultantImages, posterAspectRatio, culturalContext
      );
      setPromoPackage(prev => ({...prev, poster: { ...prev.poster, url: res.url, promptUsed: res.prompt }}));
      setPosterEditValue1(""); setPosterEditValue2("");
  };

  const handleResizePoster = async (ratio: typeof posterAspectRatio) => {
      setPosterAspectRatio(ratio);
      if (!brandProfile) return;
      const res = await generatePosterImage(
        brandProfile, posterStyle, posterInstruction, undefined, primaryLogo, posterQuality, logoPosition, selectedOffering, false, customOverlayText, selectedPalette, selectedTypography, posterNegativePrompt, { textPosition, textStyle, imageFilter }, secondaryLogo, ownerImage, consultantImages, ratio, culturalContext
      );
      setPromoPackage(prev => ({...prev, poster: { ...prev.poster, url: res.url, promptUsed: res.prompt }}));
  };

  // --- FLYER REFINEMENT ---
  const handleTextEditFlyer = async () => {
      let instruction = "";
      if (flyerTextMode === 'add') instruction = `Add the text: "${flyerEditValue1}"`;
      if (flyerTextMode === 'remove') instruction = `Remove the text: "${flyerEditValue1}"`;
      if (flyerTextMode === 'replace') instruction = `Replace the text "${flyerEditValue1}" with "${flyerEditValue2}"`;
      
      // Regenerate Flyer
      if (!brandProfile) return;
      const res = await generateFlyerImage(
        brandProfile, flyerStyle, instruction, undefined, primaryLogo, logoPosition, selectedOffering, secondaryLogo, false, ownerImage, consultantImages, flyerAspectRatio, culturalContext
      );
      setPromoPackage(prev => ({...prev, flyer: { ...prev.flyer, url: res.url, promptUsed: res.prompt }}));
      setFlyerEditValue1(""); setFlyerEditValue2("");
  };

  const handleResizeFlyer = async (ratio: typeof flyerAspectRatio) => {
      setFlyerAspectRatio(ratio);
      if (!brandProfile) return;
      const res = await generateFlyerImage(
        brandProfile, flyerStyle, "", undefined, primaryLogo, logoPosition, selectedOffering, secondaryLogo, false, ownerImage, consultantImages, ratio, culturalContext
      );
      setPromoPackage(prev => ({...prev, flyer: { ...prev.flyer, url: res.url, promptUsed: res.prompt }}));
  };

  const handleRefineCopy = async () => {
      if (!brandProfile || !promoPackage.flyerCopy.content) return;
      setIsRefiningCopy(true);
      const currentCopy = JSON.parse(promoPackage.flyerCopy.content);
      const newCopy = await refineFlyerCopy(currentCopy, copyInstruction);
      setPromoPackage(prev => ({
          ...prev,
          flyerCopy: { ...prev.flyerCopy, content: JSON.stringify(newCopy) }
      }));
      setIsRefiningCopy(false);
      setCopyInstruction('');
      saveToHistory();
  };

  const handleManualReplaceCopy = () => {
      if (!promoPackage.flyerCopy.content || !findText) return;
      let contentString = promoPackage.flyerCopy.content;
      // Simple string replacement on the JSON string to preserve structure
      const regex = new RegExp(findText, 'gi');
      contentString = contentString.replace(regex, replaceText);
      setPromoPackage(prev => ({
          ...prev,
          flyerCopy: { ...prev.flyerCopy, content: contentString }
      }));
      setFindText('');
      setReplaceText('');
      saveToHistory();
  };

  const handleDownload = async (url: string, filename: string) => {
      if (!url) return;
      const link = document.createElement('a');
      link.href = url; link.download = filename;
      document.body.appendChild(link); link.click(); document.body.removeChild(link);
  };

  // --- MAIN APP RENDER ---
  return (
    <div className={`min-h-screen transition-colors duration-300 ${theme === 'dark' ? 'bg-slate-900 text-slate-50' : 'bg-slate-50 text-slate-900'}`}>
      {/* HEADER */}
      <nav className={`fixed top-0 w-full z-50 border-b backdrop-blur-md ${theme === 'dark' ? 'bg-slate-900/80 border-slate-700' : 'bg-white/80 border-slate-200'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-2 cursor-pointer" onClick={() => setStatus('idle')}>
              <Wand2 className="w-6 h-6 text-sky-500" />
              <span className="font-serif font-bold text-xl">PromoGen AI</span>
            </div>
            <div className="flex items-center gap-4">
               <div className="relative group hidden md:block">
                  <button className="flex items-center gap-1 text-sm font-medium px-3 py-1.5 rounded-full bg-slate-100/10 border border-slate-700/50"><Globe className="w-3.5 h-3.5" /> {language}</button>
                  <div className={`absolute right-0 mt-2 w-40 rounded-lg shadow-xl border overflow-hidden hidden group-hover:block ${theme === 'dark' ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'}`}>
                    {LANGUAGES.map(lang => (<button key={lang} onClick={() => setLanguage(lang)} className="w-full text-left px-4 py-2 text-sm hover:bg-sky-500/10">{lang}</button>))}
                  </div>
               </div>
               <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="p-2 rounded-full hover:bg-slate-700/50">{theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}</button>
            </div>
          </div>
        </div>
      </nav>

      {/* --- MAIN CONTENT AREA --- */}
      <div className="pt-20 px-4 max-w-7xl mx-auto pb-20">
        
        {/* STATE: IDLE (INPUT) */}
        {status === 'idle' && (
           <div className="flex flex-col items-center justify-center min-h-[70vh] text-center">
              <h1 className="text-5xl md:text-7xl font-serif font-bold mb-6 leading-tight bg-gradient-to-r from-white via-sky-200 to-slate-400 bg-clip-text text-transparent">
                Generate Your Campaign
              </h1>
              <p className="text-lg md:text-xl text-slate-400 max-w-2xl mb-10">
                Enter your website URL or a topic description to instantly generate posters, flyers, and videos.
              </p>
              
              <div className={`w-full max-w-2xl p-2 rounded-2xl shadow-2xl mb-8 flex flex-col gap-4 ${theme === 'dark' ? 'bg-slate-800/50' : 'bg-white shadow-lg'}`}>
                  <div className="flex gap-2 p-1 bg-slate-900/50 rounded-xl">
                      <button onClick={() => setInputMode('url')} className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${inputMode === 'url' ? 'bg-sky-500 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}>Website URL</button>
                      <button onClick={() => setInputMode('topic')} className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${inputMode === 'topic' ? 'bg-sky-500 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}>Topic / Idea</button>
                  </div>
                  
                  <div className="relative">
                      {inputMode === 'url' ? (
                        <>
                           <Globe className="absolute left-4 top-4 w-5 h-5 text-slate-400" />
                           <input 
                             type="url" 
                             placeholder="https://example.com" 
                             className="w-full pl-12 pr-32 py-4 rounded-xl bg-transparent border border-slate-700 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 outline-none text-lg"
                             value={inputUrl}
                             onChange={(e) => setInputUrl(e.target.value)}
                           />
                        </>
                      ) : (
                        <textarea 
                             placeholder="Describe your business (e.g., A luxury coffee shop in Mumbai...)" 
                             className="w-full p-4 rounded-xl bg-transparent border border-slate-700 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 outline-none text-lg min-h-[100px]"
                             value={inputTopic}
                             onChange={(e) => setInputTopic(e.target.value)}
                        />
                      )}
                      <button 
                        onClick={startAnalysis}
                        className="absolute right-2 top-2 bottom-2 bg-gradient-to-r from-sky-500 to-indigo-600 text-white px-6 rounded-lg font-bold hover:shadow-[0_0_20px_rgba(14,165,233,0.5)] transition-all"
                      >
                        Analyze
                      </button>
                  </div>
              </div>
              
              {/* Pre-Campaign Assets Accordion */}
              <div className={`w-full max-w-2xl rounded-xl border overflow-hidden ${theme === 'dark' ? 'bg-slate-800/30 border-slate-700' : 'bg-white border-slate-200'}`}>
                  <button onClick={() => setShowPreUploads(!showPreUploads)} className="w-full p-4 flex justify-between items-center text-sm font-medium hover:bg-slate-700/20">
                      <span className="flex items-center gap-2"><Upload className="w-4 h-4" /> Upload Brand Assets (Optional)</span>
                      {showPreUploads ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  
                  {showPreUploads && (
                      <div className="p-4 border-t border-slate-700/50 grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                              <label className="text-xs font-bold uppercase text-slate-500">Primary Logo</label>
                              <div className="relative h-24 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center bg-slate-900/50 hover:border-sky-500 transition-colors">
                                  {primaryLogo ? <img src={`data:${primaryLogo.mimeType};base64,${primaryLogo.data}`} className="h-full object-contain" /> : <div className="text-center text-slate-500"><ImageIcon className="w-6 h-6 mx-auto mb-1"/>Upload</div>}
                                  <input type="file" onChange={(e) => handleFileUpload(e, setPrimaryLogo)} className="absolute inset-0 opacity-0 cursor-pointer" accept="image/*" />
                              </div>
                          </div>
                          <div className="space-y-2">
                              <label className="text-xs font-bold uppercase text-slate-500">Secondary Logo</label>
                              <div className="relative h-24 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center bg-slate-900/50 hover:border-sky-500 transition-colors">
                                  {secondaryLogo ? <img src={`data:${secondaryLogo.mimeType};base64,${secondaryLogo.data}`} className="h-full object-contain" /> : <div className="text-center text-slate-500"><ImageIcon className="w-6 h-6 mx-auto mb-1"/>Upload</div>}
                                  <input type="file" onChange={(e) => handleFileUpload(e, setSecondaryLogo)} className="absolute inset-0 opacity-0 cursor-pointer" accept="image/*" />
                              </div>
                          </div>
                          <div className="space-y-2">
                              <label className="text-xs font-bold uppercase text-slate-500">Owner Photo</label>
                              <div className="relative h-24 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center bg-slate-900/50 hover:border-sky-500 transition-colors">
                                  {ownerImage ? <img src={`data:${ownerImage.mimeType};base64,${ownerImage.data}`} className="h-full object-contain" /> : <div className="text-center text-slate-500"><UserIcon className="w-6 h-6 mx-auto mb-1"/>Upload</div>}
                                  <input type="file" onChange={(e) => handleFileUpload(e, setOwnerImage)} className="absolute inset-0 opacity-0 cursor-pointer" accept="image/*" />
                              </div>
                          </div>
                          <div className="space-y-2">
                              <label className="text-xs font-bold uppercase text-slate-500">Team (Max 3)</label>
                              <div className="relative h-24 border-2 border-dashed border-slate-600 rounded-lg flex items-center justify-center bg-slate-900/50 hover:border-sky-500 transition-colors">
                                  <div className="text-center text-slate-500"><UserIcon className="w-6 h-6 mx-auto mb-1"/>{consultantImages.length}/3 Added</div>
                                  <input type="file" onChange={handleConsultantUpload} className="absolute inset-0 opacity-0 cursor-pointer" accept="image/*" />
                              </div>
                          </div>
                          <div className="space-y-2">
                              <label className="text-xs font-bold uppercase text-slate-500">Poster Quality</label>
                              <div className="flex gap-2">
                                  {['1K', '2K', '4K'].map((q) => (
                                      <button 
                                          key={q} 
                                          onClick={() => setPosterQuality(q as any)} 
                                          className={`flex-1 py-2 text-xs font-bold rounded-lg border ${posterQuality === q ? 'bg-sky-500 text-white border-sky-500' : 'bg-transparent text-slate-400 border-slate-600'}`}
                                      >
                                          {q}
                                      </button>
                                  ))}
                              </div>
                          </div>
                          
                          <div className="space-y-2">
                              <label className="text-xs font-bold uppercase text-slate-500">Poster Ratio</label>
                              <div className="flex gap-2">
                                  {ASPECT_RATIOS.map((r) => (
                                      <button 
                                          key={r} 
                                          onClick={() => setPosterAspectRatio(r)} 
                                          className={`flex-1 py-2 text-xs font-bold rounded-lg border ${posterAspectRatio === r ? 'bg-sky-500 text-white border-sky-500' : 'bg-transparent text-slate-400 border-slate-600'}`}
                                      >
                                          {r}
                                      </button>
                                  ))}
                              </div>
                          </div>
                          
                          <div className="space-y-2">
                              <label className="text-xs font-bold uppercase text-slate-500">Flyer Ratio</label>
                              <div className="flex gap-2">
                                  {FLYER_ASPECT_RATIOS.map((r) => (
                                      <button 
                                          key={r} 
                                          onClick={() => setFlyerAspectRatio(r)} 
                                          className={`flex-1 py-2 text-xs font-bold rounded-lg border ${flyerAspectRatio === r ? 'bg-sky-500 text-white border-sky-500' : 'bg-transparent text-slate-400 border-slate-600'}`}
                                      >
                                          {r}
                                      </button>
                                  ))}
                              </div>
                          </div>

                      </div>
                  )}
              </div>
           </div>
        )}

        {/* STATE: LOADING / ANALYZING / GENERATING */}
        {(status === 'analyzing' || status === 'generating') && (
            <div className="flex flex-col items-center justify-center min-h-[60vh]">
                <div className="relative w-24 h-24 mb-8">
                    <div className="absolute inset-0 border-4 border-slate-700 rounded-full"></div>
                    <div className="absolute inset-0 border-4 border-t-sky-500 rounded-full animate-spin"></div>
                    <Wand2 className="absolute inset-0 m-auto w-8 h-8 text-sky-500 animate-pulse" />
                </div>
                <h2 className="text-2xl font-bold animate-pulse">{loadingMessage}</h2>
            </div>
        )}

        {/* STATE: STRATEGY SELECTION */}
        {status === 'selecting_strategy' && brandProfile && (
            <div className="max-w-4xl mx-auto">
                <h2 className="text-3xl font-serif font-bold mb-6">Confirm Campaign Strategy</h2>
                
                <div className={`p-6 rounded-2xl mb-8 ${theme === 'dark' ? 'bg-slate-800' : 'bg-white shadow-lg'}`}>
                    <h3 className="text-xl font-bold mb-4 flex items-center gap-2"><Globe className="text-sky-400"/> Brand Profile</h3>
                    <div className="grid md:grid-cols-2 gap-6">
                        <div>
                            <p className="text-sm text-slate-500 uppercase font-bold">Name</p>
                            <p className="text-lg font-semibold">{brandProfile.name}</p>
                        </div>
                        <div>
                            <p className="text-sm text-slate-500 uppercase font-bold">Vibe</p>
                            <p className="text-lg font-semibold">{brandProfile.vibe}</p>
                        </div>
                        <div className="col-span-2">
                            <p className="text-sm text-slate-500 uppercase font-bold">Description</p>
                            <p className="text-slate-300">{brandProfile.description}</p>
                        </div>
                        <div className="col-span-2">
                            <label className="text-sm text-slate-500 uppercase font-bold">Cultural Context</label>
                            <input 
                                type="text" 
                                placeholder="e.g. Pune City, Traditional Marathi, Diwali Festival..." 
                                className="w-full mt-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                                value={culturalContext}
                                onChange={e => setCulturalContext(e.target.value)}
                            />
                        </div>
                    </div>
                </div>

                <h3 className="text-xl font-bold mb-4">Choose Focus Offering</h3>
                <div className="grid md:grid-cols-2 gap-4 mb-8">
                    {brandProfile.offerings.map((offering, idx) => (
                        <div 
                           key={idx} 
                           onClick={() => setSelectedOffering(offering)}
                           className={`p-4 rounded-xl border cursor-pointer transition-all ${selectedOffering === offering ? 'bg-sky-500/10 border-sky-500 shadow-lg' : 'bg-slate-800/50 border-slate-700 hover:border-slate-500'}`}
                        >
                            <h4 className="font-bold text-lg text-sky-400">{offering.name}</h4>
                            <p className="text-sm text-slate-400 mt-2">{offering.description.substring(0, 100)}...</p>
                        </div>
                    ))}
                    <div 
                       onClick={() => setSelectedOffering(undefined)}
                       className={`p-4 rounded-xl border cursor-pointer transition-all ${!selectedOffering ? 'bg-sky-500/10 border-sky-500 shadow-lg' : 'bg-slate-800/50 border-slate-700 hover:border-slate-500'}`}
                    >
                        <h4 className="font-bold text-lg text-sky-400">General Brand Promotion</h4>
                        <p className="text-sm text-slate-400 mt-2">Focus on overall brand identity and awareness.</p>
                    </div>
                </div>
                
                <div className="flex gap-4 mb-8">
                     <div className="flex-1">
                        <label className="block text-xs font-bold uppercase text-slate-500 mb-2">Poster Style</label>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                            {POSTER_STYLES.slice(0, 4).map(style => (
                                <button key={style} onClick={() => setPosterStyle(style)} className={`py-2 px-3 rounded-lg text-xs font-bold border ${posterStyle === style ? 'bg-white text-slate-900 border-white' : 'border-slate-600 text-slate-400 hover:border-slate-400'}`}>
                                    {style}
                                </button>
                            ))}
                        </div>
                     </div>
                     <div className="flex-1">
                        <label className="block text-xs font-bold uppercase text-slate-500 mb-2">Flyer Style</label>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                            {FLYER_STYLES.slice(0, 4).map(style => (
                                <button key={style} onClick={() => setFlyerStyle(style)} className={`py-2 px-3 rounded-lg text-xs font-bold border ${flyerStyle === style ? 'bg-white text-slate-900 border-white' : 'border-slate-600 text-slate-400 hover:border-slate-400'}`}>
                                    {style}
                                </button>
                            ))}
                        </div>
                     </div>
                </div>

                <button onClick={handleGenerateCampaign} className="w-full py-4 bg-gradient-to-r from-sky-500 to-indigo-600 rounded-xl font-bold text-lg shadow-lg shadow-sky-500/20 hover:scale-[1.01] transition-transform">
                    Generate Campaign Assets
                </button>
            </div>
        )}

        {/* STATE: RESULTS DASHBOARD */}
        {status === 'complete' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                
                {/* LEFT COL: ASSETS */}
                <div className="lg:col-span-8 space-y-8">
                    {/* POSTER CARD */}
                    <div className={`rounded-2xl overflow-hidden border ${theme === 'dark' ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'}`}>
                        <div className="p-4 border-b border-slate-700 flex justify-between items-center bg-slate-900/50">
                            <h3 className="font-bold flex items-center gap-2"><ImageIcon className="text-sky-400"/> Promotional Poster</h3>
                            <div className="flex gap-2">
                                <button onClick={() => handleDownload(promoPackage.poster.url!, 'poster.png')} className="px-3 py-1 bg-sky-600 hover:bg-sky-500 rounded-lg text-xs font-bold flex items-center gap-1"><Download className="w-3 h-3"/> Download</button>
                                <button onClick={() => handleDownload(promoPackage.poster.url!, 'poster.png')} className="px-3 py-1 border border-slate-600 hover:bg-slate-700 rounded-lg text-xs font-bold flex items-center gap-1"><Edit className="w-3 h-3"/> Edit in External App</button>
                            </div>
                        </div>
                        <div className="p-6">
                            <div className={`bg-slate-900 rounded-xl overflow-hidden relative group mx-auto ${posterAspectRatio === '1:1' ? 'aspect-square' : posterAspectRatio === '16:9' ? 'aspect-video' : 'aspect-[9/16]'}`}>
                                {promoPackage.poster.url ? (
                                    <img src={promoPackage.poster.url} alt="Poster" className="w-full h-full object-cover" />
                                ) : <div className="w-full h-full flex items-center justify-center text-slate-600">Generating...</div>}
                            </div>
                            
                            {/* Poster Dimensions Toolbar */}
                            <div className="flex justify-center gap-2 mt-4">
                                {ASPECT_RATIOS.map(ratio => (
                                    <button 
                                        key={ratio} 
                                        onClick={() => handleResizePoster(ratio)}
                                        className={`px-3 py-1 rounded text-xs font-bold border ${posterAspectRatio === ratio ? 'bg-sky-500 text-white border-sky-500' : 'bg-transparent text-slate-400 border-slate-600'}`}
                                    >
                                        {ratio}
                                    </button>
                                ))}
                            </div>

                            {/* Refine Controls */}
                            <div className="mt-4 pt-4 border-t border-slate-700/50">
                                <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">Text Tools</h4>
                                <div className="p-3 bg-slate-900/50 rounded-lg mb-4">
                                     <div className="flex gap-2 mb-2 border-b border-slate-700 pb-2">
                                         {['add', 'remove', 'replace'].map(mode => (
                                             <button 
                                                key={mode} 
                                                onClick={() => setPosterTextMode(mode as any)} 
                                                className={`flex-1 py-1 text-xs font-bold uppercase rounded ${posterTextMode === mode ? 'bg-slate-700 text-white' : 'text-slate-500 hover:text-slate-300'}`}
                                             >
                                                 {mode}
                                             </button>
                                         ))}
                                     </div>
                                     <div className="flex gap-2">
                                         {posterTextMode === 'add' && <input placeholder="Text to Add" className="flex-1 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm" value={posterEditValue1} onChange={e => setPosterEditValue1(e.target.value)} />}
                                         {posterTextMode === 'remove' && <input placeholder="Text to Remove" className="flex-1 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm" value={posterEditValue1} onChange={e => setPosterEditValue1(e.target.value)} />}
                                         {posterTextMode === 'replace' && (
                                             <>
                                                <input placeholder="Old Text" className="flex-1 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm" value={posterEditValue1} onChange={e => setPosterEditValue1(e.target.value)} />
                                                <input placeholder="New Text" className="flex-1 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm" value={posterEditValue2} onChange={e => setPosterEditValue2(e.target.value)} />
                                             </>
                                         )}
                                         <button onClick={handleTextEditPoster} className="bg-sky-600 px-3 rounded text-sm font-bold">Apply</button>
                                     </div>
                                </div>

                                <div className="flex gap-2 mb-2">
                                    <input type="text" placeholder="Refine Style Instructions (e.g. Make it darker)" value={customOverlayText} onChange={e => setCustomOverlayText(e.target.value)} className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm" />
                                    <button onClick={handleRefinePoster} className="px-4 bg-slate-700 hover:bg-slate-600 rounded-lg text-sm font-bold">Refine</button>
                                </div>
                                <button onClick={handleGetPosterVariations} disabled={isGeneratingMorePosters} className="w-full py-2 border border-slate-600 rounded-lg text-sm text-slate-400 hover:bg-slate-700 transition-colors flex items-center justify-center gap-2">
                                    {isGeneratingMorePosters ? <RefreshCw className="w-4 h-4 animate-spin"/> : <Grid className="w-4 h-4"/>} Generate 2 More Variations
                                </button>
                                
                                {posterGallery.length > 0 && (
                                    <div className="grid grid-cols-4 gap-2 mt-4">
                                        {posterGallery.map((img, idx) => (
                                            <div key={idx} onClick={() => setPromoPackage(prev => ({...prev, poster: { ...prev.poster, url: img.url }}))} className="aspect-square rounded-lg overflow-hidden border border-slate-700 cursor-pointer hover:border-sky-500">
                                                <img src={img.url} className="w-full h-full object-cover" />
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* FLYER CARD */}
                    <div className={`rounded-2xl overflow-hidden border ${theme === 'dark' ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'}`}>
                        <div className="p-4 border-b border-slate-700 flex justify-between items-center bg-slate-900/50">
                            <h3 className="font-bold flex items-center gap-2"><Layers className="text-pink-400"/> Promotional Flyer</h3>
                             <div className="flex gap-2">
                                <button onClick={() => handleDownload(promoPackage.flyer.url!, 'flyer.png')} className="px-3 py-1 bg-sky-600 hover:bg-sky-500 rounded-lg text-xs font-bold flex items-center gap-1"><Download className="w-3 h-3"/> Download</button>
                            </div>
                        </div>
                        <div className="p-6">
                            <div className={`bg-slate-900 rounded-xl overflow-hidden relative mx-auto ${flyerAspectRatio === '1:1' ? 'aspect-square' : flyerAspectRatio === '9:16' ? 'aspect-[9/16]' : 'aspect-[3/4]'}`}>
                                {promoPackage.flyer.url ? (
                                    <img src={promoPackage.flyer.url} alt="Flyer" className="w-full h-full object-cover" />
                                ) : <div className="w-full h-full flex items-center justify-center text-slate-600">Generating...</div>}
                            </div>
                             
                             {/* Flyer Dimensions Toolbar */}
                             <div className="flex justify-center gap-2 mt-4">
                                {FLYER_ASPECT_RATIOS.map(ratio => (
                                    <button 
                                        key={ratio} 
                                        onClick={() => handleResizeFlyer(ratio)}
                                        className={`px-3 py-1 rounded text-xs font-bold border ${flyerAspectRatio === ratio ? 'bg-sky-500 text-white border-sky-500' : 'bg-transparent text-slate-400 border-slate-600'}`}
                                    >
                                        {ratio}
                                    </button>
                                ))}
                            </div>

                             <div className="mt-4 pt-4 border-t border-slate-700/50">
                                <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">Text Tools</h4>
                                <div className="p-3 bg-slate-900/50 rounded-lg mb-4">
                                     <div className="flex gap-2 mb-2 border-b border-slate-700 pb-2">
                                         {['add', 'remove', 'replace'].map(mode => (
                                             <button 
                                                key={mode} 
                                                onClick={() => setFlyerTextMode(mode as any)} 
                                                className={`flex-1 py-1 text-xs font-bold uppercase rounded ${flyerTextMode === mode ? 'bg-slate-700 text-white' : 'text-slate-500 hover:text-slate-300'}`}
                                             >
                                                 {mode}
                                             </button>
                                         ))}
                                     </div>
                                     <div className="flex gap-2">
                                         {flyerTextMode === 'add' && <input placeholder="Text to Add" className="flex-1 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm" value={flyerEditValue1} onChange={e => setFlyerEditValue1(e.target.value)} />}
                                         {flyerTextMode === 'remove' && <input placeholder="Text to Remove" className="flex-1 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm" value={flyerEditValue1} onChange={e => setFlyerEditValue1(e.target.value)} />}
                                         {flyerTextMode === 'replace' && (
                                             <>
                                                <input placeholder="Old Text" className="flex-1 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm" value={flyerEditValue1} onChange={e => setFlyerEditValue1(e.target.value)} />
                                                <input placeholder="New Text" className="flex-1 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm" value={flyerEditValue2} onChange={e => setFlyerEditValue2(e.target.value)} />
                                             </>
                                         )}
                                         <button onClick={handleTextEditFlyer} className="bg-sky-600 px-3 rounded text-sm font-bold">Apply</button>
                                     </div>
                                </div>

                                <button onClick={handleGetFlyerVariations} disabled={isGeneratingMoreFlyers} className="w-full py-2 border border-slate-600 rounded-lg text-sm text-slate-400 hover:bg-slate-700 transition-colors flex items-center justify-center gap-2">
                                    {isGeneratingMoreFlyers ? <RefreshCw className="w-4 h-4 animate-spin"/> : <Grid className="w-4 h-4"/>} Generate 2 More Variations
                                </button>
                                {flyerGallery.length > 0 && (
                                    <div className="grid grid-cols-4 gap-2 mt-4">
                                        {flyerGallery.map((img, idx) => (
                                            <div key={idx} onClick={() => setPromoPackage(prev => ({...prev, flyer: { ...prev.flyer, url: img.url }}))} className="aspect-[3/4] rounded-lg overflow-hidden border border-slate-700 cursor-pointer hover:border-sky-500">
                                                <img src={img.url} className="w-full h-full object-cover" />
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* VIDEO CARD */}
                    <div className={`rounded-2xl overflow-hidden border ${theme === 'dark' ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'}`}>
                        <div className="p-4 border-b border-slate-700 flex justify-between items-center bg-slate-900/50">
                            <h3 className="font-bold flex items-center gap-2"><Video className="text-purple-400"/> Commercial Video</h3>
                        </div>
                        <div className="p-6">
                            {promoPackage.video.status === 'completed' && promoPackage.video.url ? (
                                <video src={promoPackage.video.url} controls className="w-full rounded-xl shadow-lg" />
                            ) : promoPackage.video.status === 'generating' ? (
                                <div className="aspect-video bg-slate-900 rounded-xl flex items-center justify-center animate-pulse"><p>Rendering Video...</p></div>
                            ) : (
                                <div className="aspect-video bg-slate-900/50 rounded-xl flex flex-col items-center justify-center p-8 text-center border border-dashed border-slate-700">
                                    <Video className="w-12 h-12 text-slate-600 mb-4" />
                                    <p className="text-slate-400 mb-4">Generate a 5-10s professional commercial using the Veo model.</p>
                                    <button onClick={handleManualGenerateVideo} className="px-6 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-bold">Generate Video</button>
                                </div>
                            )}
                            {promoPackage.video.content && (
                                <div className="mt-4 p-4 bg-slate-900 rounded-lg text-sm text-slate-400 font-mono whitespace-pre-wrap">
                                    {promoPackage.video.content}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* RIGHT COL: COPY & HISTORY */}
                <div className="lg:col-span-4 space-y-6">
                    {/* COPY CARD */}
                    <div className={`rounded-2xl p-6 border ${theme === 'dark' ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'}`}>
                        <h3 className="font-bold mb-4 flex items-center gap-2"><FileText className="text-green-400"/> Ad Copy</h3>
                        {promoPackage.flyerCopy.status === 'completed' ? (() => {
                             const copy = JSON.parse(promoPackage.flyerCopy.content || '{}');
                             return (
                                 <div className="space-y-4">
                                     <div>
                                         <p className="text-xs font-bold text-slate-500 uppercase">Headline</p>
                                         <p className="font-serif text-lg font-bold">{copy.headline}</p>
                                     </div>
                                     <div>
                                         <p className="text-xs font-bold text-slate-500 uppercase">Body</p>
                                         <p className="text-sm text-slate-300 leading-relaxed">{copy.body}</p>
                                     </div>
                                     <div>
                                         <p className="text-xs font-bold text-slate-500 uppercase">Call to Action</p>
                                         <p className="text-sky-400 font-bold">{copy.cta}</p>
                                     </div>

                                     {/* COPY CORRECTION TOOLS */}
                                     <div className="pt-4 border-t border-slate-700 mt-4">
                                         <p className="text-xs font-bold text-slate-500 uppercase mb-2">Auto-Refine (AI)</p>
                                         <div className="flex gap-2 mb-4">
                                             <input 
                                                type="text" 
                                                placeholder="e.g. Fix spelling of 'Dr. Prerana'" 
                                                className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs"
                                                value={copyInstruction}
                                                onChange={(e) => setCopyInstruction(e.target.value)}
                                             />
                                             <button onClick={handleRefineCopy} disabled={isRefiningCopy} className="px-2 bg-sky-600 rounded-lg text-xs font-bold">{isRefiningCopy ? '...' : 'Fix'}</button>
                                         </div>
                                         
                                         <p className="text-xs font-bold text-slate-500 uppercase mb-2">Manual Find & Replace</p>
                                         <div className="flex gap-2">
                                             <input 
                                                 type="text" placeholder="Find" 
                                                 className="w-1/3 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs"
                                                 value={findText} onChange={e => setFindText(e.target.value)}
                                             />
                                             <input 
                                                 type="text" placeholder="Replace" 
                                                 className="w-1/3 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs"
                                                 value={replaceText} onChange={e => setReplaceText(e.target.value)}
                                             />
                                             <button onClick={handleManualReplaceCopy} className="bg-slate-700 rounded-lg px-2 text-xs font-bold">Go</button>
                                         </div>
                                     </div>
                                 </div>
                             );
                        })() : <div className="animate-pulse h-40 bg-slate-700/50 rounded-xl"></div>}
                    </div>
                    
                    {/* HISTORY LIST */}
                    <div className={`rounded-2xl p-6 border ${theme === 'dark' ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'}`}>
                        <h3 className="font-bold mb-4 flex items-center gap-2"><List className="text-slate-400"/> Recent Campaigns</h3>
                        <div className="space-y-2">
                            {history.length === 0 && <p className="text-sm text-slate-500">No history yet.</p>}
                            {history.slice(0, 5).map(item => (
                                <div key={item.id} className="p-3 bg-slate-900/50 rounded-lg border border-slate-700/50 hover:border-sky-500 cursor-pointer transition-all">
                                    <p className="font-bold text-sm text-slate-200">{item.brandProfile.name}</p>
                                    <p className="text-xs text-slate-500">{new Date(item.timestamp).toLocaleDateString()}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        )}

      </div>
    </div>
  );
};

export default App;