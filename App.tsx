
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Image as ImageIcon, 
  Sparkles, 
  Trash2, 
  Download, 
  Copy, 
  Upload,
  X,
  History,
  Wand2,
  Lock,
  Unlock,
  MessageSquare,
  Send,
  Bot,
  Zap,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Eraser,
  Share2,
  ZoomIn,
  ZoomOut,
  Info,
  Archive,
  User,
  Palette,
  Shirt,
  Mountain,
  Smile,
  ChevronDown,
  ChevronUp,
  Pencil,
  Aperture,
  Settings,
  Key,
  ExternalLink,
  Activity,
  AlertTriangle,
  CheckCircle,
  XCircle,
  StopCircle,
  Save,
  Power,
  Layers,
  ArrowRight,
  Sliders,
  Scissors,
  RefreshCw
} from 'lucide-react';
import { generateImage, analyzeImage, sendChatMessage } from './services/geminiService';
import { ReferenceImage, AspectRatio, GeneratedResult, AppTab, ChatMessage, Toast as ToastType } from './types';
import JSZip from 'jszip';

// --- Helper Components ---

const Button = ({ 
  children, 
  onClick, 
  variant = 'primary', 
  className = '', 
  disabled = false,
  icon: Icon,
  title
}: any) => {
  const baseStyle = "px-4 py-2.5 rounded-lg font-medium transition-all duration-200 flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed";
  const variants = {
    primary: "bg-gradient-to-r from-primary-600 to-indigo-600 hover:from-primary-500 hover:to-indigo-500 text-white shadow-lg shadow-primary-900/20",
    secondary: "bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700",
    danger: "bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20",
    ghost: "hover:bg-slate-800 text-slate-400 hover:text-slate-200",
    icon: "p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg"
  };

  return (
    <button 
      onClick={onClick} 
      disabled={disabled}
      title={title}
      className={`${baseStyle} ${variants[variant as keyof typeof variants]} ${className}`}
    >
      {Icon && <Icon size={18} />}
      {children}
    </button>
  );
};

const Toast = ({ message, type, onDismiss }: { message: string, type: 'success' | 'error' | 'warning', onDismiss: () => void }) => {
  const icons = {
    success: <CheckCircle className="text-green-400" />,
    error: <XCircle className="text-red-400" />,
    warning: <AlertTriangle className="text-yellow-400" />,
  };

  useEffect(() => {
    const timer = setTimeout(onDismiss, 6000); // Slightly longer duration
    return () => clearTimeout(timer);
  }, [onDismiss]);

  return (
    <div className={`w-full max-w-sm bg-slate-800 border border-slate-700 rounded-lg shadow-2xl p-4 flex items-start gap-3 animate-in slide-in-from-bottom-5`}>
      {icons[type]}
      <p className="flex-1 text-sm text-slate-200 leading-snug">{message}</p>
      <button onClick={onDismiss} className="text-slate-500 hover:text-white">
        <X size={16} />
      </button>
    </div>
  );
};

// --- Constants ---

const ART_STYLES: Record<string, string> = {
  "None": "",
  "Cinematic": "cinematic lighting, movie scene, 8k, highly detailed, shallow depth of field, color graded, masterpiece",
  "Photorealistic": "raw photo, f/1.8, realistic skin texture, natural lighting, 8k uhd, dslr, high fidelity",
  "Monochrome": "black and white photography, high contrast, film noir style, dramatic lighting, timeless, grayscale",
  "Anime": "anime style, studio ghibli, vibrant colors, cell shaded, detailed background, makoto shinkai style",
  "Digital Art": "digital art, trending on artstation, sharp focus, illustration, concept art, highly detailed",
  "Oil Painting": "oil painting texture, thick brushstrokes, classical art style, canvas texture, impressionism",
  "Cyberpunk": "cyberpunk, neon lights, futuristic, synthwave, high contrast, night city, glowing",
  "3D Render": "3D render, unreal engine 5, octane render, ray tracing, hyperrealistic, clay material",
  "Vintage": "vintage photo, polaroid style, film grain, faded colors, 1990s aesthetic, retro",
  "Watercolor": "watercolor painting, soft edges, pastel colors, artistic, splashing, paper texture"
};

const MAGIC_PRESETS = [
  { name: "Watercolor", prompt: "transform into a watercolor painting, artistic style, soft edges" },
  { name: "Cyberpunk", prompt: "cyberpunk style, neon lights, futuristic city atmosphere, high contrast" },
  { name: "Anime", prompt: "anime style, studio ghibli inspired, vibrant colors, 2D flat shading" },
  { name: "Oil Painting", prompt: "oil painting style, textured brushstrokes, classic art" },
  { name: "Pencil Sketch", prompt: "pencil sketch, graphite drawing, black and white, rough lines" },
  { name: "Vintage Film", prompt: "vintage photo style, film grain, faded colors, retro aesthetic" },
  { name: "Brighten", prompt: "brighten image, professional lighting, studio lights, clear visibility" },
  { name: "Darken & Moody", prompt: "dark and moody atmosphere, low key lighting, dramatic shadows" },
  { name: "Black & White", prompt: "black and white photography, monochrome, high contrast" },
  { name: "HDR", prompt: "HDR enhancement, vibrant colors, sharp details, high dynamic range" },
];

const ANALYSIS_TEMPLATES: Record<string, string> = {
  "Simple Identification": "Identify the main subject or object in this image. Provide the name, species, or model if applicable. Keep it concise.",
  "Replication Prompt (Detailed)": "Create an ultra-detailed prompt to recreate this image. Describe the clothing materials, patterns, specific pose, lighting angle, and background texture.",
  "Detailed Description": "Describe this image in extreme detail, focusing on visual elements, colors, and composition.",
  "Social Media Caption": "Write 3 catchy social media captions for this image with hashtags.",
  "Midjourney Style": "Write a prompt strictly in Midjourney format, including parameters like --ar, --v, and --stylize.",
};

// --- Main App ---

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>(AppTab.GENERATE);
  
  // API Key State
  const [apiKey, setApiKey] = useState("");
  const [tempApiKey, setTempApiKey] = useState(""); // For input field
  const [showSettings, setShowSettings] = useState(false);
  
  // Generation State
  const [prompt, setPrompt] = useState("");
  const [referenceImages, setReferenceImages] = useState<ReferenceImage[]>([]);
  const [generatedImage, setGeneratedImage] = useState<GeneratedResult | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStatus, setGenerationStatus] = useState("");
  
  // Config State
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('1:1');
  const [quality, setQuality] = useState<'1k'|'2k'>('1k');

  // Magic Edit State
  const [magicImage, setMagicImage] = useState<ReferenceImage | null>(null);
  const [magicResult, setMagicResult] = useState<GeneratedResult | null>(null);
  const [magicPrompt, setMagicPrompt] = useState("");
  const [isMagicGenerating, setIsMagicGenerating] = useState(false);
  const [objectToRemove, setObjectToRemove] = useState("");

  // Advanced Character & Style State
  const [isStyleExpanded, setIsStyleExpanded] = useState(false);
  const [faceExpression, setFaceExpression] = useState("None");
  const [hairStyle, setHairStyle] = useState("");
  const [hairColor, setHairColor] = useState("None");
  const [outfit, setOutfit] = useState("");
  const [background, setBackground] = useState("");
  const [artStyle, setArtStyle] = useState("None");

  // Analysis State
  const [analyzeImg, setAnalyzeImg] = useState<ReferenceImage | null>(null);
  const [analysisResult, setAnalysisResult] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeTemplateKey, setAnalyzeTemplateKey] = useState("Simple Identification");

  // Chat State
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([
    { id: '1', role: 'model', text: 'Hello! I am your AI creative assistant. Ask me to help you write a prompt, brainstorm ideas, or explain generation settings.', timestamp: Date.now() }
  ]);
  const [chatInput, setChatInput] = useState("");
  const [isChatting, setIsChatting] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // History
  const [history, setHistory] = useState<GeneratedResult[]>([]);
  const [isZipping, setIsZipping] = useState(false);
  
  // Gallery & Preview State
  const [selectedHistoryIndex, setSelectedHistoryIndex] = useState<number | null>(null);
  const [isZoomed, setIsZoomed] = useState(false);
  
  // Toast Notifications
  const [toasts, setToasts] = useState<ToastType[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const analyzeInputRef = useRef<HTMLInputElement>(null);
  const magicInputRef = useRef<HTMLInputElement>(null);
  
  // Cancellation Ref
  const isCancelledRef = useRef<boolean>(false);

  const addToast = useCallback((toast: Omit<ToastType, 'id'>) => {
    const id = Date.now().toString();
    setToasts(prev => [...prev, { ...toast, id }]);
  }, []);
  
  const dismissToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };
  
  const clearAllToasts = () => {
    setToasts([]);
  };

  // Load API Key from LocalStorage on mount
  useEffect(() => {
    const savedKey = localStorage.getItem('genmorph_api_key');
    if (savedKey) {
      setApiKey(savedKey);
      setTempApiKey(savedKey);
    }
  }, []);

  // Scroll chat to bottom
  useEffect(() => {
    if (activeTab === AppTab.CHAT) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatHistory, activeTab]);

  // Reset Zoom when changing images
  useEffect(() => {
    setIsZoomed(false);
  }, [selectedHistoryIndex]);

  // Keyboard navigation for gallery
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (selectedHistoryIndex === null) return;
      if (e.key === 'ArrowLeft') navigateGallery(-1);
      if (e.key === 'ArrowRight') navigateGallery(1);
      if (e.key === 'Escape') setSelectedHistoryIndex(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedHistoryIndex, history]);

  // --- Handlers ---

  const saveApiKey = () => {
    const trimmedKey = tempApiKey.trim();
    
    if (trimmedKey === "") {
        clearApiKey();
        return;
    }

    if (trimmedKey === apiKey) {
      addToast({ type: 'success', message: 'Key is already active.' });
      return;
    }
    
    setApiKey(trimmedKey);
    localStorage.setItem('genmorph_api_key', trimmedKey);
    setTempApiKey(trimmedKey);
    addToast({ type: 'success', message: 'Personal API Key Saved!' });
  };
  
  const clearApiKey = () => {
    setApiKey("");
    setTempApiKey("");
    localStorage.removeItem('genmorph_api_key');
    addToast({ type: 'warning', message: 'Key removed.' });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, target: 'ref' | 'analyze' | 'magic') => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file: File) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const base64 = ev.target?.result as string;
        const newImg: ReferenceImage = {
          id: Math.random().toString(36).substr(2, 9),
          data: base64,
          mimeType: file.type,
          isFaceLocked: false
        };

        if (target === 'ref') {
          if (referenceImages.length < 4) {
            setReferenceImages(prev => [...prev, newImg]);
          } else {
            addToast({ type: 'warning', message: 'Maximum of 4 reference images allowed.' });
          }
        } else if (target === 'analyze') {
          setAnalyzeImg(newImg);
        } else if (target === 'magic') {
          setMagicImage(newImg);
          setMagicResult(null); // Clear previous result when new image loaded
        }
      };
      reader.readAsDataURL(file);
    });
    
    if (e.target) e.target.value = '';
  };

  const removeReferenceImage = (id: string) => {
    setReferenceImages(prev => prev.filter(img => img.id !== id));
  };

  const toggleFaceLock = (id: string) => {
    setReferenceImages(prev => prev.map(img => 
      img.id === id ? { ...img, isFaceLocked: !img.isFaceLocked } : img
    ));
  };

  const handleGenerate = async () => {
    clearAllToasts();
    if (!prompt.trim() && referenceImages.length === 0 && !outfit && !background && artStyle === "None") {
      addToast({ type: 'warning', message: 'Please enter a prompt or style.' });
      return;
    }
    setIsGenerating(true);
    isCancelledRef.current = false;
    setGenerationStatus("Initializing...");
    try {
      let finalPrompt = prompt;
      const modifiers = [];
      if (artStyle && artStyle !== "None") modifiers.push(`Art Style: ${artStyle} (${ART_STYLES[artStyle]})`);
      if (faceExpression && faceExpression !== "None") modifiers.push(`Face expression: ${faceExpression}`);
      if (hairStyle) modifiers.push(`Hair style: ${hairStyle}`);
      if (hairColor && hairColor !== "None") modifiers.push(`Hair color: ${hairColor}`);
      if (outfit) modifiers.push(`Wearing: ${outfit}`);
      if (background) modifiers.push(`Background: ${background}`);
      if (modifiers.length > 0) finalPrompt = `${prompt.trim()}. ${modifiers.join(', ')}.`;
      const isCancelledCheck = () => isCancelledRef.current;
      const updateStatusCallback = (status: string) => setGenerationStatus(status);
      const result = await generateImage(finalPrompt, referenceImages, aspectRatio, isCancelledCheck, updateStatusCallback, quality, apiKey);
      const generatedResult: GeneratedResult = { imageUrl: result.imageUrl, prompt: finalPrompt, timestamp: Date.now(), model: result.modelUsed };
      setGeneratedImage(generatedResult);
      setHistory(prev => [generatedResult, ...prev]);
      addToast({ type: 'success', message: `Success! Generated with ${result.modelUsed}` });
      setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 100);
    } catch (error: any) {
        const message = error.message || "An unknown error occurred.";
        if (message.includes("cancelled")) { addToast({ type: 'warning', message: 'Cancelled.' }); } 
        else if (message.toLowerCase().includes("permission") || message.includes("403")) { addToast({ type: 'error', message: "Quota Limit. Please add your own Free API Key in Settings to continue." }); setShowSettings(true); } 
        else { addToast({ type: 'error', message: `Failed: ${message}` }); }
    } finally { setIsGenerating(false); setGenerationStatus(""); }
  };

  const handleMagicGenerate = async (customPrompt?: string) => {
    if (!magicImage) { addToast({ type: 'warning', message: 'Please upload a source image.' }); return; }
    
    const finalPrompt = customPrompt || magicPrompt;
    if (!finalPrompt.trim()) { addToast({ type: 'warning', message: 'Please describe the changes or select a preset.' }); return; }
    
    setIsMagicGenerating(true);
    isCancelledRef.current = false;
    
    try {
      const isCancelledCheck = () => isCancelledRef.current;
      const updateStatusCallback = (status: string) => {}; // Silent updates for magic
      
      // Magic Edit is essentially Image-to-Image generation
      const result = await generateImage(
        `Edit Instruction: ${finalPrompt}. Keep the composition and main subject of the reference image, but apply this change.`,
        [magicImage],
        aspectRatio, // Will be overridden by reference image usually
        isCancelledCheck,
        updateStatusCallback,
        '1k',
        apiKey
      );
      
      const generatedResult: GeneratedResult = {
        imageUrl: result.imageUrl,
        prompt: `Magic Edit: ${finalPrompt}`,
        timestamp: Date.now(),
        model: result.modelUsed
      };
      
      setMagicResult(generatedResult);
      setHistory(prev => [generatedResult, ...prev]); // Still save to history
      addToast({ type: 'success', message: 'Magic Edit Applied!' });
      
    } catch (error: any) {
        addToast({ type: 'error', message: `Magic Edit Failed: ${error.message}` });
    } finally {
      setIsMagicGenerating(false);
    }
  };
  
  const handleMagicRemoveBackground = () => {
    handleMagicGenerate("Remove the background entirely. Isolate the main subject on a clean, solid or transparent background. Do not change the subject.");
  };

  const handleMagicRemoveObject = () => {
    if (!objectToRemove.trim()) { addToast({type: 'warning', message: 'Type what you want to remove.'}); return; }
    handleMagicGenerate(`Remove the ${objectToRemove} from the image. Seamlessly fill the empty space (inpainting) to match the surrounding environment. Do not change anything else.`);
  };

  const stopGeneration = () => {
    isCancelledRef.current = true;
  };

  const handleShare = async (imageUrl: string, text: string) => {
    try {
      const blob = await (await fetch(imageUrl)).blob();
      const file = new File([blob], "genmorph-creation.png", { type: blob.type });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: 'GenMorph Creation', text: text, files: [file] });
      } else {
        await navigator.clipboard.writeText(imageUrl);
        addToast({ type: 'success', message: 'Image URL copied to clipboard.' });
      }
    } catch (error) {
      console.error("Error sharing:", error);
      addToast({ type: 'error', message: 'Could not share image.' });
    }
  };

  const handleAnalyze = async () => {
    if (!analyzeImg) return;
    setIsAnalyzing(true);
    try {
      const instruction = ANALYSIS_TEMPLATES[analyzeTemplateKey] || ANALYSIS_TEMPLATES["Simple Identification"];
      const result = await analyzeImage(analyzeImg, instruction, apiKey);
      setAnalysisResult(result);
    } catch (e: any) {
      addToast({ type: 'error', message: e.message || "Analysis failed." });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleChatSend = async () => {
    if (!chatInput.trim()) return;
    const userMsg: ChatMessage = { id: Date.now().toString(), role: 'user', text: chatInput, timestamp: Date.now() };
    setChatHistory(prev => [...prev, userMsg]);
    setChatInput("");
    setIsChatting(true);
    try {
      const responseText = await sendChatMessage(chatHistory, userMsg.text, apiKey);
      const modelMsg: ChatMessage = { id: (Date.now() + 1).toString(), role: 'model', text: responseText, timestamp: Date.now() };
      setChatHistory(prev => [...prev, modelMsg]);
    } catch (e: any) {
      setChatHistory(prev => [...prev, { id: Date.now().toString(), role: 'model', text: `Sorry, I encountered an error: ${e.message}`, timestamp: Date.now() }]);
    } finally { setIsChatting(false); }
  };

  const handleChatEdit = (msgId: string, oldText: string) => {
    const index = chatHistory.findIndex(m => m.id === msgId);
    if (index === -1) return;
    setChatInput(oldText);
    const newHistory = chatHistory.slice(0, index);
    setChatHistory(newHistory);
  };

  const clearChat = () => {
    setChatHistory([
      { id: '1', role: 'model', text: 'Hello! I am your AI creative assistant. Ask me to help you write a prompt, brainstorm ideas, or explain generation settings.', timestamp: Date.now() }
    ]);
    setChatInput("");
  };

  const copyToPrompt = (text: string) => {
    setPrompt(text);
    addToast({ type: 'success', message: 'Prompt copied to Studio!' });
    setActiveTab(AppTab.GENERATE);
  };
  
  const sendToMagic = (imageUrl: string) => {
     // We need to convert url to base64 if it's not already (though our history usually is)
     // Assuming standard flow where history items are base64 data uris
     if (imageUrl.startsWith('data:')) {
        const newImg: ReferenceImage = {
          id: Math.random().toString(36).substr(2, 9),
          data: imageUrl,
          mimeType: imageUrl.substring(imageUrl.indexOf(':') + 1, imageUrl.indexOf(';')),
          isFaceLocked: false
        };
        setMagicImage(newImg);
        setMagicResult(null); // Clear old result
        setMagicPrompt(""); // Reset prompt
        setActiveTab(AppTab.MAGIC);
        addToast({ type: 'success', message: 'Image loaded into Magic Studio' });
     } else {
        // Fallback for real URLs (not expected in this app flow but good safety)
        addToast({ type: 'error', message: 'Cannot edit external URLs directly.' });
     }
  };

  const deleteHistoryItem = (timestamp: number) => {
    setHistory(prev => prev.filter(item => item.timestamp !== timestamp));
    if (selectedHistoryIndex !== null) {
      setSelectedHistoryIndex(null);
    }
  };

  const clearGallery = () => {
    setHistory([]);
    setGeneratedImage(null); 
    setSelectedHistoryIndex(null);
  };

  const navigateGallery = (direction: number) => {
    if (selectedHistoryIndex === null) return;
    const newIndex = selectedHistoryIndex + direction;
    if (newIndex >= 0 && newIndex < history.length) {
      setSelectedHistoryIndex(newIndex);
    }
  };

  const clearGeneratedResult = () => {
    setGeneratedImage(null);
  };
  
  const clearPrompt = () => {
    setPrompt("");
    setFaceExpression("None");
    setHairStyle("");
    setHairColor("None");
    setOutfit("");
    setBackground("");
    setArtStyle("None");
    setAspectRatio('1:1');
    setQuality('1k');
  };
  
  const downloadAllHistory = async () => {
    if (history.length === 0) return;
    try {
      setIsZipping(true);
      const zip = new JSZip();
      const folder = zip.folder("genmorph_gallery");
      if (!folder) throw new Error("Could not create zip folder");
      history.forEach((item, index) => {
        const base64Data = item.imageUrl.split(',')[1];
        if (base64Data) {
           const date = new Date(item.timestamp).toISOString().split('T')[0];
           folder.file(`image_${index + 1}_${date}.png`, base64Data, {base64: true});
        }
      });
      const content = await zip.generateAsync({type: "blob"});
      const url = window.URL.createObjectURL(content);
      const link = document.createElement('a');
      link.href = url;
      link.download = `genmorph_gallery_${Date.now()}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Zip Error", error);
      addToast({ type: 'error', message: 'Failed to create zip file.' });
    } finally {
      setIsZipping(false);
    }
  };

  const openLatestResult = () => {
    if (history.length > 0) {
      setSelectedHistoryIndex(0);
    }
  };

  return (
    <div className="h-screen bg-slate-950 text-slate-200 flex flex-col overflow-hidden font-sans">
      
      {/* Toast Notification Container */}
      <div className="fixed top-4 right-4 z-[100] w-full max-w-sm space-y-2">
        {toasts.map(toast => (
          <Toast key={toast.id} {...toast} onDismiss={() => dismissToast(toast.id)} />
        ))}
      </div>
      
      {/* Header */}
      <header className="h-16 border-b border-slate-800 bg-slate-900/50 flex items-center justify-between px-4 sm:px-6 shrink-0 backdrop-blur-md z-20 relative">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-primary-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-primary-900/20">
            <Sparkles className="text-white" size={24} />
          </div>
          <h1 className="hidden sm:block text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">
            GenMorph Studio
          </h1>
        </div>
        
        <div className="flex items-center gap-4">
           <nav className="flex gap-1 bg-slate-900/50 p-1 rounded-xl border border-slate-800 overflow-x-auto no-scrollbar max-w-[60vw]">
            {[
              { id: AppTab.GENERATE, icon: Layers, label: 'Studio' },
              { id: AppTab.MAGIC, icon: Wand2, label: 'Magic' },
              { id: AppTab.ANALYZE, icon:  Aperture, label: 'Analyze' },
              { id: AppTab.CHAT, icon: MessageSquare, label: 'Chat' },
              { id: AppTab.HISTORY, icon: History, label: 'Gallery' }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as AppTab)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                  activeTab === tab.id 
                    ? 'bg-slate-800 text-white shadow-sm' 
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                <tab.icon size={16} />
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </nav>

          <button 
            onClick={() => setShowSettings(!showSettings)}
            className={`p-2 rounded-lg transition-all relative ${showSettings ? 'bg-slate-800 text-white ring-2 ring-primary-500/50' : 'text-slate-400 hover:text-white'}`}
            title="Settings & API Key"
          >
            <Settings size={20} />
            {apiKey && <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-green-500 rounded-full border border-slate-900 shadow-[0_0_8px_rgba(34,197,94,0.8)]"></span>}
          </button>
        </div>

        {/* SETTINGS POPUP */}
        {showSettings && (
          <div className="absolute top-16 right-4 w-96 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-5 z-50 animate-in slide-in-from-top-2">
             <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Settings size={16}/> Settings
                </h3>
                <button onClick={() => setShowSettings(false)} className="text-slate-500 hover:text-white"><X size={16}/></button>
             </div>
             
             <div className="space-y-4">
               {/* POWER SOURCE INDICATOR */}
               <div className={`p-3 rounded-lg border flex items-center gap-3 ${apiKey ? 'bg-green-500/10 border-green-500/30' : 'bg-slate-800 border-slate-700'}`}>
                  <div className={`p-2 rounded-full ${apiKey ? 'bg-green-500 text-black' : 'bg-slate-700 text-slate-400'}`}>
                    <Power size={16} />
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Active Power Source</p>
                    <p className={`text-sm font-bold ${apiKey ? 'text-green-400' : 'text-slate-300'}`}>
                      {apiKey ? 'PERSONAL QUOTA (ACTIVE)' : 'SYSTEM / SHARED QUOTA'}
                    </p>
                  </div>
               </div>

               <div>
                 <div className="flex justify-between items-center mb-2">
                    <label className="text-xs font-medium text-slate-500">API Key (Gemini / Imagen)</label>
                    <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" className="text-[10px] font-bold bg-green-600 hover:bg-green-500 text-white px-2 py-1 rounded flex items-center gap-1">
                        GET FREE KEY <ExternalLink size={10}/>
                    </a>
                 </div>
                 <div className="flex gap-2">
                   <div className="relative flex-1">
                     <input 
                      type="password"
                      value={tempApiKey}
                      onChange={(e) => setTempApiKey(e.target.value)}
                      placeholder="Paste your key here..."
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-3 py-2 text-sm text-white focus:border-primary-500 outline-none"
                     />
                     <Key size={14} className="absolute left-2.5 top-2.5 text-slate-500"/>
                   </div>
                   <Button onClick={saveApiKey} className="px-3 py-2 text-xs whitespace-nowrap" variant="primary" title="Save Key">
                     <Save size={14} /> Save
                   </Button>
                 </div>
                 
                 {apiKey && (
                    <div className="flex items-center justify-between mt-2 bg-slate-950 p-2 rounded-lg border border-slate-800">
                       <div className="text-xs text-slate-400 font-mono flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-green-500"></span>
                          Key ending in ...{apiKey.slice(-4)}
                       </div>
                       <button onClick={clearApiKey} className="text-xs text-red-400 hover:text-red-300 hover:underline font-medium">Remove Key</button>
                    </div>
                 )}
                 <p className="text-[10px] text-slate-500 mt-2 leading-relaxed">
                   * Your key is saved in your browser's Local Storage only. It is not shared with other users.
                 </p>
               </div>

               <div className="h-px bg-slate-800"></div>

               <div>
                  <h4 className="text-xs font-bold text-slate-400 mb-2 flex items-center gap-1">
                    <Activity size={12}/> Auto-Switching Models
                  </h4>
                  <div className="bg-slate-950 rounded-lg p-3 space-y-2 border border-slate-800">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] text-slate-500">1. Ultra Quality</span>
                      <span className="text-[10px] text-green-400 font-mono">Imagen 4.0</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] text-slate-500">2. High Stability</span>
                      <span className="text-[10px] text-blue-400 font-mono">Imagen 3.0</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] text-slate-500">3. Fallback</span>
                      <span className="text-[10px] text-purple-400 font-mono">Gemini Flash</span>
                    </div>
                  </div>
               </div>
             </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto relative scroll-smooth">
        
        {activeTab === AppTab.GENERATE && (
          <div className="max-w-5xl mx-auto p-4 sm:p-6 md:p-8 space-y-8 pb-24">
            
            <div className="space-y-3 bg-slate-900/30 p-6 rounded-2xl border border-slate-800/50 shadow-xl">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <label className="text-sm font-medium text-slate-300 flex items-center gap-2">
                  <Sparkles size={16} className="text-primary-500" />
                  Creative Prompt
                </label>
                <div className="flex items-center gap-2">
                   <button onClick={clearPrompt} className="p-2 hover:bg-red-500/20 hover:text-red-400 rounded-lg text-slate-400 transition-colors bg-slate-900 border border-slate-800" title="Clear Prompt & Style"><Eraser size={16} /></button>
                   <button onClick={() => navigator.clipboard.writeText(prompt)} className="p-2 hover:bg-slate-800 rounded-lg text-slate-400 transition-colors bg-slate-900 border border-slate-800" title="Copy Prompt"><Copy size={16} /></button>
                  
                  {isGenerating ? (
                    <Button onClick={stopGeneration} variant="danger" className="py-2 px-6 shadow-red-600/30 w-[190px]">
                      <StopCircle size={18} /> Stop
                    </Button>
                  ) : (
                    <Button onClick={handleGenerate} disabled={isGenerating} variant="primary" className="py-2 px-6 shadow-primary-600/30 w-[190px]">
                      <Wand2 size={18} /> Generate Image
                    </Button>
                  )}
                </div>
              </div>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe your imagination... (e.g. A futuristic cyberpunk city with neon lights)"
                className="w-full h-56 bg-slate-950/80 border border-slate-800 rounded-xl p-4 text-base focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all resize-none placeholder:text-slate-600 leading-relaxed"
              />
              {isGenerating && (
                <div className="text-center text-xs text-primary-400 animate-pulse font-mono py-1">
                  {generationStatus}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="space-y-6 h-fit">
                <div className="bg-slate-900/20 p-5 rounded-xl border border-slate-800/50 space-y-4">
                  <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-2">Configuration</h3>
                  <div className="space-y-3">
                      <label className="text-xs font-medium text-slate-500">Aspect Ratio</label>
                      <div className="grid grid-cols-3 gap-2">
                        {['1:1', '16:9', '9:16', '4:3', '3:4'].map((ratio) => (
                          <button key={ratio} onClick={() => setAspectRatio(ratio as AspectRatio)} className={`px-2 py-2 rounded-lg text-xs font-medium border transition-all ${ aspectRatio === ratio ? 'bg-slate-800 border-primary-500 text-white' : 'bg-slate-950 border-slate-800 text-slate-500 hover:border-slate-600' }`}>{ratio}</button>
                        ))}
                      </div>
                  </div>
                  <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-medium text-slate-500">Quality & Detail</label>
                        <div className="group relative"><Info size={12} className="text-slate-600 cursor-help"/><div className="absolute bottom-full right-0 mb-2 w-48 p-2 bg-black border border-slate-800 text-[10px] text-slate-300 rounded hidden group-hover:block z-10">1k: Standard. <br/>2k: Adds detail keywords.</div></div>
                      </div>
                      <div className="flex bg-slate-950 p-1 rounded-lg border border-slate-800">
                        {['1k', '2k'].map((q) => (
                          <button key={q} onClick={() => setQuality(q as '1k'|'2k')} className={`flex-1 py-2 rounded-md text-xs font-medium transition-all ${ quality === q ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-500 hover:text-slate-300' }`}>{q === '1k' ? 'Standard (1k)' : 'Detail+ (2k)'}</button>
                        ))}
                      </div>
                  </div>
                </div>
                <div className="bg-slate-900/20 rounded-xl border border-slate-800/50 overflow-hidden">
                   <button onClick={() => setIsStyleExpanded(!isStyleExpanded)} className="w-full flex items-center justify-between p-5 bg-slate-900/30 hover:bg-slate-800/50 transition-colors">
                     <div className="flex items-center gap-2 text-sm font-semibold text-slate-300 uppercase tracking-wider"><User size={16} /> Character & Style</div>
                     {isStyleExpanded ? <ChevronUp size={16} className="text-slate-500"/> : <ChevronDown size={16} className="text-slate-500"/>}
                   </button>
                   {isStyleExpanded && (
                     <div className="p-5 space-y-4 border-t border-slate-800/50 animate-in slide-in-from-top-2">
                        <div className="space-y-2">
                          <label className="text-xs font-medium text-slate-500 flex items-center gap-1"><Aperture size={12}/> Art Style</label>
                          <select value={artStyle} onChange={(e) => setArtStyle(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-300 focus:border-primary-500 outline-none">{Object.keys(ART_STYLES).map(style => (<option key={style} value={style}>{style}</option>))}</select>
                        </div>
                        <div className="h-px bg-slate-800/50 my-2"></div>
                        <div className="space-y-2">
                          <label className="text-xs font-medium text-slate-500 flex items-center gap-1"><Smile size={12}/> Expression</label>
                          <select value={faceExpression} onChange={(e) => setFaceExpression(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-300 focus:border-primary-500 outline-none"><option value="None">Auto / Prompt Based</option><option value="Happy">Happy / Smiling</option><option value="Serious">Serious / Stoic</option><option value="Surprised">Surprised / Shocked</option><option value="Angry">Angry / Fierce</option><option value="Sad">Sad / Melancholic</option><option value="Cyberpunk">Cool / Cyberpunk</option></select>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                           <div className="space-y-2"><label className="text-xs font-medium text-slate-500 flex items-center gap-1"><User size={12}/> Hair Style</label><input type="text" value={hairStyle} onChange={(e) => setHairStyle(e.target.value)} placeholder="e.g. Long Bob" className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-300 focus:border-primary-500 outline-none placeholder:text-slate-700"/></div>
                           <div className="space-y-2"><label className="text-xs font-medium text-slate-500 flex items-center gap-1"><Palette size={12}/> Hair Color</label><select value={hairColor} onChange={(e) => setHairColor(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-300 focus:border-primary-500 outline-none"><option value="None">Auto</option><option value="Black">Black</option><option value="Blonde">Blonde</option><option value="Brown">Brown</option><option value="Red">Red</option><option value="White">White/Silver</option><option value="Blue">Blue</option><option value="Pink">Pink</option><option value="Rainbow">Rainbow</option></select></div>
                        </div>
                        <div className="space-y-2"><label className="text-xs font-medium text-slate-500 flex items-center gap-1"><Shirt size={12}/> Outfit</label><input type="text" value={outfit} onChange={(e) => setOutfit(e.target.value)} placeholder="e.g. Red dress, Cyber armor, Suit" className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-300 focus:border-primary-500 outline-none placeholder:text-slate-700"/></div>
                        <div className="space-y-2"><label className="text-xs font-medium text-slate-500 flex items-center gap-1"><Mountain size={12}/> Background</label><input type="text" value={background} onChange={(e) => setBackground(e.target.value)} placeholder="e.g. Neon city, Forest, Studio" className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-300 focus:border-primary-500 outline-none placeholder:text-slate-700"/></div>
                     </div>
                   )}
                </div>
              </div>
              <div className="lg:col-span-2 space-y-4 bg-slate-900/20 p-5 rounded-xl border border-slate-800/50">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider">Reference Images ({referenceImages.length}/4)</h3>
                  <button onClick={() => fileInputRef.current?.click()} className="text-xs bg-slate-800 hover:bg-slate-700 text-white px-3 py-1.5 rounded-lg transition-colors flex items-center gap-2"><Upload size={14} /> Upload</button>
                  <input type="file" ref={fileInputRef} className="hidden" accept="image/*" multiple onChange={(e) => handleFileUpload(e, 'ref')}/>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {referenceImages.map((img, index) => (
                    <div key={img.id} className="relative aspect-square rounded-xl overflow-hidden group border border-slate-800 bg-slate-900">
                      <img src={img.data} alt="Ref" className="w-full h-full object-cover" />
                      <div className="absolute top-2 left-2 bg-black/50 rounded-full w-5 h-5 flex items-center justify-center text-[10px] text-white font-bold border border-white/20">{index + 1}</div>
                      <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 p-2">
                        <button onClick={() => toggleFaceLock(img.id)} className={`p-1.5 rounded-full w-full flex items-center justify-center gap-1 text-[10px] ${img.isFaceLocked ? 'bg-primary-500 text-white' : 'bg-slate-700 text-slate-300'}`}>{img.isFaceLocked ? <><Lock size={12} /> Face Lock</> : <><Unlock size={12} /> Unlocked</>}</button>
                        <button onClick={() => removeReferenceImage(img.id)} className="p-1.5 rounded-full bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white w-8 h-8 flex items-center justify-center"><X size={14} /></button>
                      </div>
                      {img.isFaceLocked && (<div className="absolute top-1 right-1 w-2 h-2 bg-primary-500 rounded-full shadow-lg shadow-primary-500/50 ring-2 ring-black"></div>)}
                    </div>
                  ))}
                  {referenceImages.length < 4 && (<button onClick={() => fileInputRef.current?.click()} className="aspect-square rounded-xl border-2 border-dashed border-slate-800 bg-slate-900/20 flex flex-col items-center justify-center text-slate-600 hover:text-slate-400 hover:border-slate-600 hover:bg-slate-900/40 transition-all"><Upload size={20} className="mb-2 opacity-50" /><span className="text-[10px] font-medium">Add Image</span></button>)}
                </div>
              </div>
            </div>

            {generatedImage && (
              <div className="animate-in slide-in-from-bottom-4 duration-500 pt-4 border-t border-slate-800/50">
                 <div className="flex items-center justify-between mb-4"><h2 className="text-lg font-bold text-white flex items-center gap-2"><Sparkles size={18} className="text-indigo-400" /> Result</h2><Button variant="secondary" onClick={clearGeneratedResult} className="text-xs py-1.5 px-3 h-8" icon={Eraser}>Clear Result</Button></div>
                 <div className="bg-slate-900 rounded-2xl overflow-hidden border border-slate-800 shadow-2xl relative group">
                    <div className="relative cursor-zoom-in" onClick={openLatestResult}>
                      <img src={generatedImage.imageUrl} alt="Generated Result" className="w-full h-auto max-h-[85vh] object-contain bg-black/40"/>
                       <div className="absolute top-4 right-4 bg-black/50 backdrop-blur-sm rounded-full p-2 text-white/70 opacity-0 group-hover:opacity-100 transition-opacity"><Maximize2 size={20} /></div>
                    </div>
                    <div className="bg-slate-950 border-t border-slate-800 p-4">
                       <p className="text-sm text-slate-300 mb-4 line-clamp-2 font-light">{generatedImage.prompt}</p>
                       <div className="flex items-center gap-2 overflow-x-auto pb-1">
                          <a href={generatedImage.imageUrl} download={`genmorph-${Date.now()}.png`} className="flex-1"><Button variant="primary" className="w-full whitespace-nowrap" icon={Download}>Download</Button></a>
                          <Button variant="secondary" className="flex-1 whitespace-nowrap" onClick={() => sendToMagic(generatedImage.imageUrl)} icon={Wand2}>Edit in Magic Studio</Button>
                          <Button variant="secondary" className="flex-1 whitespace-nowrap" onClick={() => handleShare(generatedImage.imageUrl, generatedImage.prompt)} icon={Share2}>Share</Button>
                          <Button variant="secondary" title="Copy Prompt" onClick={() => { navigator.clipboard.writeText(generatedImage.prompt); addToast({type: 'success', message: 'Prompt copied!'}); }} icon={Copy} />
                       </div>
                       <p className="text-center text-slate-600 text-[10px] mt-2">Generated by {generatedImage.model} • Saved to Gallery</p>
                    </div>
                 </div>
              </div>
            )}
            {!generatedImage && !isGenerating && (<div className="py-12 text-center border-t border-slate-800/50"><div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-slate-900/50 mb-4"><ImageIcon className="text-slate-600" size={32} /></div><p className="text-slate-500">Result will appear here automatically.</p></div>)}
          </div>
        )}
        
        {activeTab === AppTab.MAGIC && (
          <div className="max-w-[1400px] mx-auto p-4 sm:p-6 h-full flex flex-col">
            <div className="text-center mb-6">
               <h2 className="text-2xl font-bold text-white mb-1">Magic Studio</h2>
               <p className="text-slate-400 text-sm">Transform, fix, or reimagine your photos with smart AI editing tools.</p>
            </div>
            
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-6 min-h-0 pb-8">
              
              {/* LEFT: Source Image */}
              <div className="flex flex-col space-y-3 h-full lg:h-auto">
                 <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2"><Upload size={14}/> Source Image</h3>
                 <div 
                   onClick={() => !magicImage && magicInputRef.current?.click()}
                   className={`flex-1 min-h-[300px] rounded-2xl border-2 border-dashed transition-all relative group overflow-hidden bg-slate-950 ${
                     magicImage ? 'border-slate-700' : 'border-slate-700 hover:border-primary-500/50 hover:bg-slate-800/30 cursor-pointer flex flex-col items-center justify-center'
                   }`}
                 >
                    <input type="file" ref={magicInputRef} className="hidden" accept="image/*" onChange={(e) => handleFileUpload(e, 'magic')} />
                    
                    {magicImage ? (
                      <>
                        <img src={magicImage.data} alt="Source" className="w-full h-full object-contain p-2" />
                        <button onClick={(e) => {e.stopPropagation(); setMagicImage(null); setMagicResult(null);}} className="absolute top-4 right-4 bg-black/50 hover:bg-red-500/80 text-white p-2 rounded-full transition-colors backdrop-blur-md"><Trash2 size={16}/></button>
                      </>
                    ) : (
                      <>
                        <div className="w-16 h-16 bg-slate-800 rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform"><ImageIcon className="text-slate-500" size={32} /></div>
                        <p className="text-slate-300 font-medium">Upload photo to edit</p>
                        <p className="text-slate-500 text-xs mt-1">Click to upload or drag and drop</p>
                      </>
                    )}
                 </div>
              </div>

              {/* MIDDLE: Result Area (Kept in View) */}
              <div className="flex flex-col space-y-3 h-full lg:h-auto">
                 <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2"><Sparkles size={14} className="text-primary-500"/> Magic Result</h3>
                 <div className={`flex-1 min-h-[300px] rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden relative flex flex-col ${!magicResult ? 'items-center justify-center' : ''}`}>
                    {isMagicGenerating ? (
                       <div className="text-center p-6">
                          <div className="w-12 h-12 border-4 border-primary-500/30 border-t-primary-500 rounded-full animate-spin mx-auto mb-4"></div>
                          <p className="text-slate-300 font-medium animate-pulse">Applying Magic...</p>
                          <p className="text-slate-500 text-xs mt-1">This might take a few seconds.</p>
                       </div>
                    ) : magicResult ? (
                       <>
                          <div className="flex-1 relative bg-black/20">
                            <img src={magicResult.imageUrl} alt="Magic Result" className="w-full h-full object-contain" />
                          </div>
                          <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center gap-2">
                             <a href={magicResult.imageUrl} download={`genmorph-magic-${Date.now()}.png`} className="flex-1"><Button variant="primary" className="w-full text-xs py-2" icon={Download}>Download</Button></a>
                             <button onClick={() => sendToMagic(magicResult.imageUrl)} className="p-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-300" title="Use this result as new source"><RefreshCw size={16}/></button>
                          </div>
                       </>
                    ) : (
                       <div className="text-center p-6 opacity-40">
                          <Wand2 size={48} className="mx-auto mb-3 text-slate-500"/>
                          <p className="text-slate-400 text-sm">Result will appear here</p>
                       </div>
                    )}
                 </div>
              </div>

              {/* RIGHT: Controls */}
              <div className="flex flex-col space-y-6 h-full overflow-y-auto pr-2 bg-slate-900/20 p-4 rounded-2xl border border-slate-800/50">
                 
                 {/* Smart Tools Section */}
                 <div className="space-y-3">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1"><Zap size={12}/> Smart Tools</h3>
                    <div className="grid grid-cols-2 gap-2">
                       <button onClick={handleMagicRemoveBackground} disabled={!magicImage || isMagicGenerating} className="bg-slate-800 hover:bg-slate-700 border border-slate-700 p-3 rounded-xl flex flex-col items-center gap-2 transition-all disabled:opacity-50">
                          <Scissors size={20} className="text-pink-400" />
                          <span className="text-xs font-medium text-slate-300">Remove BG</span>
                       </button>
                       <div className="relative group">
                          <div className="bg-slate-800 border border-slate-700 p-3 rounded-xl flex flex-col items-center gap-2 h-full">
                             <Eraser size={20} className="text-blue-400" />
                             <span className="text-xs font-medium text-slate-300">Remove Object</span>
                          </div>
                          {/* Hover/Focus Input for Eraser */}
                          <div className="absolute inset-0 bg-slate-800 rounded-xl p-2 flex flex-col justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                             <input 
                                type="text" 
                                value={objectToRemove} 
                                onChange={(e) => setObjectToRemove(e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                                placeholder="What to remove?" 
                                className="w-full bg-slate-950 text-xs px-2 py-1 rounded border border-slate-700 mb-1"
                             />
                             <button onClick={handleMagicRemoveObject} disabled={!magicImage || isMagicGenerating} className="bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold py-1 rounded">GO</button>
                          </div>
                       </div>
                    </div>
                 </div>

                 <div className="h-px bg-slate-800"></div>

                 <div className="space-y-3">
                    <label className="text-xs text-slate-500 font-medium uppercase tracking-wider">Custom Instruction</label>
                    <textarea 
                      value={magicPrompt}
                      onChange={(e) => setMagicPrompt(e.target.value)}
                      placeholder="Describe your edit manually (e.g. 'Add a red hat', 'Make it rainy') or choose a preset below..."
                      className="w-full h-28 bg-slate-950 border border-slate-700 rounded-lg p-3 text-sm focus:border-primary-500 focus:ring-1 focus:ring-primary-500 outline-none resize-none"
                    />
                 </div>

                 <div className="space-y-3">
                   <label className="text-xs text-slate-500 font-medium uppercase tracking-wider flex items-center gap-1"><Sliders size={12}/> Quick Presets</label>
                   <div className="grid grid-cols-2 gap-2">
                      {MAGIC_PRESETS.map(preset => (
                        <button 
                          key={preset.name}
                          onClick={() => setMagicPrompt(preset.prompt)}
                          className="px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-xs text-slate-300 hover:text-white transition-all text-left truncate"
                        >
                          {preset.name}
                        </button>
                      ))}
                   </div>
                 </div>

                 <div className="mt-auto pt-4">
                    <Button 
                      onClick={() => handleMagicGenerate()}
                      disabled={isMagicGenerating || !magicImage} 
                      className="w-full py-4 text-lg shadow-xl shadow-indigo-900/20"
                      variant="primary"
                    >
                      {isMagicGenerating ? 'Processing...' : 'Apply Changes'}
                    </Button>
                 </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === AppTab.ANALYZE && (
          <div className="w-full h-full overflow-y-auto p-6 flex flex-col items-center">
            <div className="w-full max-w-4xl space-y-6">
              <div className="text-center space-y-2"><h2 className="text-2xl font-bold">Image Analysis</h2><p className="text-slate-400">Upload an image to reverse-engineer its prompt or get a detailed description.</p></div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-4">
                  <div onClick={() => analyzeInputRef.current?.click()} className={`aspect-square rounded-2xl border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition-all ${ analyzeImg ? 'border-primary-500/50 bg-slate-900/50' : 'border-slate-700 hover:border-primary-500/50 hover:bg-slate-800/30' }`}>
                    {analyzeImg ? (<img src={analyzeImg.data} alt="Analyze" className="w-full h-full object-contain rounded-xl" />) : (<><Upload size={48} className="text-slate-600 mb-4" /><p className="text-slate-400 font-medium">Click to Upload Image</p></>)}
                    <input type="file" ref={analyzeInputRef} className="hidden" accept="image/*" onChange={(e) => handleFileUpload(e, 'analyze')} />
                  </div>
                  <div className="flex flex-col gap-2">
                     <select value={analyzeTemplateKey} onChange={(e) => setAnalyzeTemplateKey(e.target.value)} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm outline-none focus:border-primary-500">{Object.keys(ANALYSIS_TEMPLATES).map(key => (<option key={key} value={key}>{key}</option>))}</select>
                     <Button onClick={handleAnalyze} disabled={!analyzeImg || isAnalyzing} className="w-full">{isAnalyzing ? 'Analyzing...' : 'Analyze Image'}</Button>
                  </div>
                </div>
                <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 h-[500px] flex flex-col">
                  <div className="flex items-center justify-between mb-4"><h3 className="font-medium text-slate-300">Analysis Result</h3><div className="flex gap-2"><button onClick={() => copyToPrompt(analysisResult)} className="text-xs text-primary-400 hover:underline">Use as Prompt</button><button onClick={() => navigator.clipboard.writeText(analysisResult)} className="text-slate-500 hover:text-white"><Copy size={16} /></button></div></div>
                  <div className="flex-1 overflow-y-auto bg-slate-950/50 rounded-xl p-4 text-sm text-slate-300 leading-relaxed border border-slate-800/50">{analysisResult || <span className="text-slate-600 italic">Result will appear here...</span>}</div>
                </div>
              </div>
            </div>
          </div>
        )}
        
        {activeTab === AppTab.CHAT && (
          <div className="w-full h-full flex flex-col max-w-4xl mx-auto border-x border-slate-800 bg-slate-900/20">
            <div className="flex items-center justify-between p-4 border-b border-slate-800 bg-slate-900/80 backdrop-blur-sm sticky top-0 z-10"><h3 className="font-semibold text-slate-200 flex items-center gap-2"><Bot size={18} className="text-primary-500"/> AI Assistant</h3><button onClick={clearChat} className="p-2 text-slate-500 hover:text-red-400 hover:bg-slate-800 rounded-lg transition-colors" title="Clear Chat History"><Trash2 size={18} /></button></div>
             <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {chatHistory.map(msg => (
                  <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} group`}>
                    <div className={`max-w-[80%] relative ${ msg.role === 'user' ? 'bg-primary-600 text-white rounded-2xl rounded-tr-sm' : 'bg-slate-800 text-slate-200 rounded-2xl rounded-tl-sm border border-slate-700' }`}>
                      <div className="p-4">
                        <div className="flex items-center gap-2 mb-1 opacity-70 text-xs">{msg.role === 'user' ? <span className="font-bold">You</span> : <span className="flex items-center gap-1"><Bot size={12}/> Assistant</span>}</div>
                        <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.text}</p>
                        {msg.role === 'model' && (<button onClick={() => copyToPrompt(msg.text)} className="mt-3 text-xs bg-black/20 hover:bg-black/40 px-2 py-1 rounded flex items-center gap-1 transition-colors"><Zap size={10} /> Use this prompt</button>)}
                      </div>
                      {msg.role === 'user' && (<div className="absolute -left-8 top-2 opacity-0 group-hover:opacity-100 transition-opacity"><button onClick={() => handleChatEdit(msg.id, msg.text)} className="p-1.5 text-slate-500 hover:text-white bg-slate-800 rounded-full" title="Edit & Resend"><Pencil size={12} /></button></div>)}
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
             </div>
             <div className="p-4 border-t border-slate-800 bg-slate-900/80 backdrop-blur-sm">
               <div className="relative flex items-end gap-2">
                 <textarea rows={3} value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleChatSend(); }}} placeholder="Ask for prompt help (Shift+Enter for new line)..." className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all resize-none scrollbar-none"/>
                 <Button onClick={handleChatSend} disabled={isChatting || !chatInput.trim()} variant="primary" className="h-[46px] aspect-square !px-0 mb-[2px]"><Send size={18} /></Button>
               </div>
             </div>
          </div>
        )}

        {activeTab === AppTab.HISTORY && (
          <div className="w-full h-full overflow-y-auto p-6">
             <div className="max-w-7xl mx-auto">
               <div className="flex items-center justify-between mb-8 flex-wrap gap-3">
                 <h2 className="text-2xl font-bold flex items-center gap-3"><History className="text-primary-500" /> Gallery<span className="text-sm font-normal text-slate-500 bg-slate-900 px-2 py-1 rounded-full border border-slate-800">{history.length} items</span></h2>
                 {history.length > 0 && (<div className="flex gap-2"><Button variant="danger" onClick={clearGallery} icon={Trash2} className="text-xs py-2" title="Delete all images to free up memory">Clear All</Button><Button variant="secondary" onClick={downloadAllHistory} icon={Archive} className="text-xs py-2" disabled={isZipping}>{isZipping ? 'Zipping...' : 'Download All (ZIP)'}</Button></div>)}
               </div>
               {history.length === 0 ? (<div className="text-center py-20 text-slate-600"><ImageIcon size={48} className="mx-auto mb-4 opacity-50" /><p>No images generated yet. Go to Studio to create something!</p></div>) : (
                 <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                   {history.map((item, index) => (
                     <div key={item.timestamp} onClick={() => setSelectedHistoryIndex(index)} className="bg-slate-900 rounded-lg border border-slate-800 overflow-hidden group hover:border-primary-500/50 transition-all cursor-pointer relative">
                       <div className="aspect-square overflow-hidden bg-black relative">
                         <img src={item.imageUrl} alt="History" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                         <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"><Maximize2 className="text-white drop-shadow-md" /></div>
                       </div>
                       <div className="p-2.5 flex items-center justify-between bg-slate-950/50 border-t border-slate-800/50">
                         <p className="text-[10px] text-slate-500 truncate max-w-[80px] font-mono" title={new Date(item.timestamp).toLocaleString()}>{new Date(item.timestamp).toLocaleDateString()}</p>
                         <div className="flex items-center gap-0.5">
                           <button onClick={(e) => {e.stopPropagation(); copyToPrompt(item.prompt);}} className="p-1.5 text-slate-400 hover:text-indigo-400 hover:bg-slate-800 rounded-md transition-colors" title="Reuse Prompt (Send to Studio)"><Sparkles size={14} /></button>
                           <button onClick={(e) => {e.stopPropagation(); navigator.clipboard.writeText(item.prompt); addToast({type: 'success', message: 'Prompt copied!'});}} className="p-1.5 text-slate-400 hover:text-emerald-400 hover:bg-slate-800 rounded-md transition-colors" title="Copy Prompt to Clipboard"><Copy size={14} /></button>
                           <button onClick={(e) => {e.stopPropagation(); sendToMagic(item.imageUrl);}} className="p-1.5 text-slate-400 hover:text-purple-400 hover:bg-slate-800 rounded-md transition-colors" title="Edit in Magic Studio"><Wand2 size={14} /></button>
                           <a href={item.imageUrl} download={`genmorph-${item.timestamp}.png`} onClick={(e) => e.stopPropagation()} className="p-1.5 text-slate-400 hover:text-blue-400 hover:bg-slate-800 rounded-md transition-colors flex items-center justify-center" title="Download Image"><Download size={14} /></a>
                           <button onClick={(e) => {e.stopPropagation(); deleteHistoryItem(item.timestamp)}} className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-md transition-colors" title="Delete image"><Trash2 size={14} /></button>
                         </div>
                       </div>
                     </div>
                   ))}
                 </div>
               )}
             </div>
          </div>
        )}
      </main>

      {selectedHistoryIndex !== null && history[selectedHistoryIndex] && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col animate-in fade-in duration-200">
           <div className="h-16 flex items-center justify-between px-4 border-b border-white/10 bg-black/80 backdrop-blur-md shrink-0 z-20">
              <div className="text-white/70 text-sm flex items-center gap-2"><span className="bg-white/10 px-2 py-1 rounded text-xs">{selectedHistoryIndex + 1} / {history.length}</span></div>
              <div className="flex gap-4">
                <button onClick={() => sendToMagic(history[selectedHistoryIndex].imageUrl)} className="text-white/80 hover:text-purple-400 transition-colors" title="Edit in Magic Studio"><Wand2 size={22} /></button>
                <a href={history[selectedHistoryIndex].imageUrl} download={`genmorph-${history[selectedHistoryIndex].timestamp}.png`} className="text-white/80 hover:text-blue-400 transition-colors flex items-center" title="Download"><Download size={22} /></a>
                <button onClick={() => { navigator.clipboard.writeText(history[selectedHistoryIndex].prompt); addToast({type: 'success', message: 'Prompt copied!'}); }} className="text-white/80 hover:text-white transition-colors" title="Copy Prompt"><Copy size={22} /></button>
                <button onClick={() => handleShare(history[selectedHistoryIndex].imageUrl, history[selectedHistoryIndex].prompt)} className="text-white/80 hover:text-white transition-colors" title="Share"><Share2 size={22} /></button>
                <button onClick={() => deleteHistoryItem(history[selectedHistoryIndex].timestamp)} className="text-white/80 hover:text-red-400 transition-colors" title="Delete"><Trash2 size={22} /></button>
                <button onClick={() => setSelectedHistoryIndex(null)} className="text-white hover:text-slate-300 transition-colors"><X size={26} /></button>
              </div>
           </div>
           <div className={`flex-1 relative z-10 ${isZoomed ? 'overflow-auto' : 'overflow-hidden flex items-center justify-center'}`} onDoubleClick={() => setIsZoomed(!isZoomed)}>
              <img src={history[selectedHistoryIndex].imageUrl} alt="Full Preview" className={`transition-all duration-200 ${isZoomed ? 'w-auto h-auto min-w-[150%] cursor-zoom-out' : 'max-w-full max-h-full object-contain cursor-zoom-in'}`}/>
              
              {!isZoomed && (
                <>
                  <button onClick={(e) => { e.stopPropagation(); navigateGallery(-1); }} disabled={selectedHistoryIndex === 0} className="absolute left-4 top-1/2 -translate-y-1/2 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white disabled:opacity-0 transition-all backdrop-blur-md z-30"><ChevronLeft size={32} /></button>
                  <button onClick={(e) => { e.stopPropagation(); navigateGallery(1); }} disabled={selectedHistoryIndex === history.length - 1} className="absolute right-4 top-1/2 -translate-y-1/2 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white disabled:opacity-0 transition-all backdrop-blur-md z-30"><ChevronRight size={32} /></button>
                  
                  {/* Prompt Overlay */}
                  <div className="absolute bottom-0 inset-x-0 p-6 z-20 bg-gradient-to-t from-black/90 via-black/70 to-transparent">
                    <div className="max-w-3xl mx-auto space-y-4 text-center">
                        <p className="text-sm text-white/90 font-light leading-relaxed drop-shadow-md line-clamp-3">{history[selectedHistoryIndex].prompt}</p>
                        <div className="flex items-center justify-center gap-3">
                            <button onClick={() => { navigator.clipboard.writeText(history[selectedHistoryIndex].prompt); addToast({type: 'success', message: 'Prompt copied!'}); }} className="px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 backdrop-blur-md text-xs text-white transition-all flex items-center gap-2">
                                <Copy size={14} /> Copy Prompt
                            </button>
                            <button onClick={() => { copyToPrompt(history[selectedHistoryIndex].prompt); setSelectedHistoryIndex(null); }} className="px-4 py-1.5 rounded-full bg-primary-500/30 hover:bg-primary-500/50 border border-primary-500/30 backdrop-blur-md text-xs text-primary-100 transition-all flex items-center gap-2">
                                <Sparkles size={14} /> Reuse
                            </button>
                        </div>
                    </div>
                  </div>
                </>
              )}
           </div>
        </div>
      )}
    </div>
  );
}
