import React, { useState, useEffect, useRef, useCallback } from "react";
import { Mic, MicOff, Loader2, Volume2, VolumeX, Keyboard, Send, Trash2, Terminal, Activity, ShieldCheck, Cpu } from "lucide-react";
import { getMJResponse, getMJAudio, resetMJSession } from "./services/geminiService";
import { processCommand } from "./services/commandService";
import { LiveSessionManager } from "./services/liveService";
import Visualizer from "./components/Visualizer";
import PermissionModal from "./components/PermissionModal";
import { playPCM } from "./utils/audioUtils";
import { motion, AnimatePresence } from "motion/react";

type AppState = "idle" | "listening" | "processing" | "speaking";

interface ChatMessage {
  id: string;
  sender: "user" | "mj";
  text: string;
  isCommand?: boolean;
}

interface SystemLog {
  id: string;
  timestamp: string;
  type: "info" | "success" | "warning" | "error" | "cmd";
  message: string;
}

interface ScheduledTask {
  id: string;
  task: string;
  dueTime: number;
  completed: boolean;
}

declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

export default function App() {
  const [appState, setAppState] = useState<AppState>("idle");
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = localStorage.getItem("mj_chat_history");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Failed to parse chat history", e);
      }
    }
    return [];
  });
  const [systemLogs, setSystemLogs] = useState<SystemLog[]>([]);
  const [scheduledTasks, setScheduledTasks] = useState<ScheduledTask[]>(() => {
    const saved = localStorage.getItem("mj_scheduled_tasks");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Failed to parse scheduled tasks", e);
      }
    }
    return [];
  });
  const [isDashboardOpen, setIsDashboardOpen] = useState(false);
  const [cpuUsage, setCpuUsage] = useState(12);
  const [ramUsage, setRamUsage] = useState(4.2);

  const addLog = (message: string, type: SystemLog["type"] = "info") => {
    const newLog: SystemLog = {
      id: Date.now().toString(),
      timestamp: new Date().toLocaleTimeString(),
      type,
      message
    };
    setSystemLogs(prev => [newLog, ...prev].slice(0, 50));
  };

  useEffect(() => {
    const interval = setInterval(() => {
      setCpuUsage(prev => Math.max(5, Math.min(95, prev + (Math.random() * 10 - 5))));
      setRamUsage(prev => Math.max(2, Math.min(16, prev + (Math.random() * 0.2 - 0.1))));
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const messagesRef = useRef(messages);

  const [isMuted, setIsMuted] = useState(false);

  useEffect(() => {
    messagesRef.current = messages;
    localStorage.setItem("mj_chat_history", JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    localStorage.setItem("mj_scheduled_tasks", JSON.stringify(scheduledTasks));
  }, [scheduledTasks]);

  // Task Scheduler Check
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setScheduledTasks(prev => {
        const dueTasks = prev.filter(t => !t.completed && t.dueTime <= now);
        if (dueTasks.length > 0) {
          dueTasks.forEach(task => {
            addLog(`Task Due: ${task.task}`, "warning");
            setMessages(m => [...m, { 
              id: `task-${task.id}`, 
              sender: "mj", 
              text: `🚨 REMINDER: Ashwani, you asked me to remind you to: "${task.task}". Ab jaldi se kaam khatam karo!` 
            }]);
            
            // Play alert sound or speak if not muted
            if (!isMuted) {
              getMJAudio(`Reminder: ${task.task}`).then(audio => {
                if (audio) playPCM(audio);
              });
            }
          });
          return prev.map(t => dueTasks.find(dt => dt.id === t.id) ? { ...t, completed: true } : t);
        }
        return prev;
      });
    }, 5000); // Check every 5 seconds
    return () => clearInterval(interval);
  }, [isMuted]);

  useEffect(() => {
    if (liveSessionRef.current) {
      liveSessionRef.current.isMuted = isMuted;
    }
  }, [isMuted]);

  const [showTextInput, setShowTextInput] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const [isSessionActive, setIsSessionActive] = useState(false);

  const liveSessionRef = useRef<LiveSessionManager | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, appState]);

  const handleTextCommand = useCallback(async (finalTranscript: string) => {
    if (!finalTranscript.trim()) {
      setAppState("idle");
      return;
    }

    setMessages((prev) => [...prev, { id: Date.now().toString(), sender: "user", text: finalTranscript }]);
    addLog(`User Input: ${finalTranscript}`, "info");
    
    // If live session is active, send text through it
    if (isSessionActive && liveSessionRef.current) {
      liveSessionRef.current.sendText(finalTranscript);
      return;
    }

    setAppState("processing");

    // 1. Check for browser commands
    const commandResult = processCommand(finalTranscript);

    let responseText = "";

    if (commandResult.isBrowserAction) {
      responseText = commandResult.action;
      
      if (commandResult.error) {
        addLog(commandResult.error, "error");
        setMessages((prev) => [...prev, { id: Date.now().toString() + "-err", sender: "mj", text: `⚠️ SYSTEM ERROR: ${commandResult.error}` }]);
        
        // Speak the error message if not muted
        if (!isMuted) {
          setAppState("speaking");
          const audioBase64 = await getMJAudio(commandResult.action); // MJ's sassy refusal
          if (audioBase64) {
            await playPCM(audioBase64);
          }
          setAppState("idle");
        }
      } else {
        setMessages((prev) => [...prev, { id: Date.now().toString() + "-z", sender: "mj", text: responseText }]);
        addLog(`Executing Command: ${commandResult.action}`, "cmd");
      }

      if (commandResult.terminalCommand && !commandResult.error) {
        addLog(`> ${commandResult.terminalCommand}`, "info");
        setTimeout(() => {
          let output = "OK";
          if (commandResult.terminalCommand?.includes("dir") || commandResult.terminalCommand?.includes("ls")) {
            output = "Volume in drive C is Windows\nDirectory of C:\\Users\\Ashwani\n\n04/13/2026  10:50 AM    <DIR>          Desktop\n04/13/2026  10:50 AM    <DIR>          Documents\n04/13/2026  10:50 AM    <DIR>          Downloads\n04/13/2026  10:50 AM             1,024 secret_plans.txt";
          } else if (commandResult.terminalCommand?.includes("ping")) {
            output = "Pinging google.com [142.250.190.46] with 32 bytes of data:\nReply from 142.250.190.46: bytes=32 time=12ms TTL=117\nReply from 142.250.190.46: bytes=32 time=11ms TTL=117";
          } else if (commandResult.terminalCommand?.includes("systeminfo")) {
            output = "OS Name:                   Microsoft Windows 11 Pro\nOS Version:                10.0.22631 N/A Build 22631\nSystem Type:               x64-based PC";
          }
          addLog(`[TERMINAL] ${output}`, "success");
        }, 1000);
      }
      
      if (commandResult.schedule) {
        const newTask: ScheduledTask = {
          id: Date.now().toString(),
          task: commandResult.schedule.task,
          dueTime: Date.now() + commandResult.schedule.delayMs,
          completed: false
        };
        setScheduledTasks(prev => [...prev, newTask]);
        addLog(`Task Scheduled: ${newTask.task}`, "success");
      }

      if (!isMuted) {
        setAppState("speaking");
        const audioBase64 = await getMJAudio(responseText);
        if (audioBase64) {
          await playPCM(audioBase64);
        }
      }

      setAppState("idle");

      setTimeout(() => {
        if (commandResult.url) {
          window.open(commandResult.url, "_blank");
        }
      }, 1500);
    } else {
      // 2. General Chit-Chat via Gemini
      responseText = await getMJResponse(finalTranscript, messagesRef.current);
      setMessages((prev) => [...prev, { id: Date.now().toString() + "-z", sender: "mj", text: responseText }]);
      addLog(`MJ Response Generated`, "success");
      
      if (!isMuted) {
        setAppState("speaking");
        const audioBase64 = await getMJAudio(responseText);
        if (audioBase64) {
          await playPCM(audioBase64);
        }
      }
      setAppState("idle");
    }
  }, [isMuted, isSessionActive]);

  useEffect(() => {
    return () => {
      if (liveSessionRef.current) {
        liveSessionRef.current.stop();
      }
    };
  }, []);

  const toggleListening = async () => {
    if (isSessionActive) {
      setIsSessionActive(false);
      if (liveSessionRef.current) {
        liveSessionRef.current.stop();
        liveSessionRef.current = null;
      }
      setAppState("idle");
      resetMJSession();
    } else {
      try {
        setIsSessionActive(true);
        resetMJSession();
        
        const session = new LiveSessionManager();
        session.isMuted = isMuted;
        liveSessionRef.current = session;
        
        session.onStateChange = (state) => {
          setAppState(state);
        };
        
        session.onMessage = (sender, text) => {
          setMessages((prev) => [...prev, { id: Date.now().toString() + "-" + sender, sender, text }]);
          if (sender === "mj") addLog(`Live Response: ${text.substring(0, 30)}...`, "success");
        };
        
        session.onCommand = (url) => {
          setTimeout(() => {
            window.open(url, "_blank");
          }, 1000);
        };

        await session.start();
      } catch (e) {
        console.error("Failed to start session", e);
        setShowPermissionModal(true);
        setIsSessionActive(false);
        setAppState("idle");
      }
    }
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    
    handleTextCommand(textInput);
    setTextInput("");
    setShowTextInput(false);
  };

  return (
    <div className="h-[100dvh] w-screen bg-[#050505] text-white flex flex-col items-center justify-between font-sans relative overflow-hidden m-0 p-0">
      {showPermissionModal && (
        <PermissionModal 
          onClose={() => setShowPermissionModal(false)} 
        />
      )}

      {/* System Dashboard Overlay */}
      <AnimatePresence>
        {isDashboardOpen && (
          <motion.div
            initial={{ opacity: 0, x: -300 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -300 }}
            className="absolute left-0 top-0 h-full w-full md:w-80 bg-black/80 backdrop-blur-xl border-r border-white/10 z-30 p-6 flex flex-col gap-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-mono font-bold text-cyan-400 flex items-center gap-2">
                <Terminal size={20} /> SYSTEM CONSOLE
              </h2>
              <button onClick={() => setIsDashboardOpen(false)} className="text-white/40 hover:text-white">✕</button>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white/5 rounded-xl p-3 border border-white/10">
                <div className="flex items-center gap-2 text-[10px] text-white/40 mb-1">
                  <Cpu size={12} /> CPU USAGE
                </div>
                <div className="text-xl font-mono text-cyan-400">{cpuUsage.toFixed(1)}%</div>
              </div>
              <div className="bg-white/5 rounded-xl p-3 border border-white/10">
                <div className="flex items-center gap-2 text-[10px] text-white/40 mb-1">
                  <Activity size={12} /> RAM
                </div>
                <div className="text-xl font-mono text-cyan-400">{ramUsage.toFixed(1)}GB</div>
              </div>
            </div>

            {/* Logs */}
            <div className="flex-1 flex flex-col gap-2 overflow-hidden">
              <div className="text-[10px] text-white/40 font-mono uppercase tracking-widest">Live Logs</div>
              <div className="flex-1 overflow-y-auto pr-2 scrollbar-hide flex flex-col gap-2 font-mono text-[11px]">
                {systemLogs.map(log => (
                  <div key={log.id} className="flex flex-col gap-0.5 border-l-2 border-white/5 pl-2 py-1">
                    <div className="flex justify-between text-[9px] opacity-40">
                      <span>{log.timestamp}</span>
                      <span className={`uppercase ${
                        log.type === "success" ? "text-green-400" :
                        log.type === "error" ? "text-red-400" :
                        log.type === "warning" ? "text-yellow-400" :
                        log.type === "cmd" ? "text-cyan-400" : "text-white"
                      }`}>{log.type}</span>
                    </div>
                    <div className="text-white/80 break-words">{log.message}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Scheduled Tasks */}
            <div className="h-1/3 flex flex-col gap-2 overflow-hidden border-t border-white/10 pt-4">
              <div className="flex justify-between items-center">
                <div className="text-[10px] text-white/40 font-mono uppercase tracking-widest">Scheduled Tasks</div>
                {scheduledTasks.length > 0 && (
                  <button 
                    onClick={() => setScheduledTasks(prev => prev.filter(t => !t.completed))}
                    className="text-[9px] text-red-400 hover:underline"
                  >
                    Clear Done
                  </button>
                )}
              </div>
              <div className="flex-1 overflow-y-auto pr-2 scrollbar-hide flex flex-col gap-2 font-mono text-[10px]">
                {scheduledTasks.length === 0 ? (
                  <div className="text-white/20 italic">No tasks scheduled</div>
                ) : (
                  scheduledTasks.sort((a, b) => b.dueTime - a.dueTime).map(task => (
                    <div key={task.id} className={`p-2 rounded bg-white/5 border border-white/5 flex flex-col gap-1 ${task.completed ? 'opacity-40' : ''}`}>
                      <div className="flex justify-between items-start">
                        <span className="text-white/90 truncate max-w-[150px]">{task.task}</span>
                        {task.completed ? (
                          <span className="text-green-400 text-[8px] uppercase">Done</span>
                        ) : (
                          <span className="text-cyan-400 text-[8px] uppercase">Pending</span>
                        )}
                      </div>
                      <div className="text-[8px] text-white/30">
                        Due: {new Date(task.dueTime).toLocaleTimeString()}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-white/10">
              <div className="flex items-center gap-2 text-green-400 text-[10px] font-mono">
                <ShieldCheck size={12} /> SYSTEM SECURE
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cinematic Background Gradients */}
      <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none">
        <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-violet-900/20 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] bg-pink-900/20 blur-[120px] rounded-full" />
      </div>

      {/* Header */}
      <header className="absolute top-0 left-0 w-full flex justify-between items-center z-20 shrink-0 px-6 py-4 md:px-12 md:py-6">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center font-bold text-sm shadow-[0_0_15px_rgba(6,182,212,0.5)]">
            M
          </div>
          <div className="flex flex-col">
            <h1 className="text-xl font-serif font-medium tracking-wide opacity-90">MJ</h1>
            <span className="text-[10px] text-cyan-400 font-mono uppercase tracking-widest">System Admin Mode</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsDashboardOpen(!isDashboardOpen)}
            className={`p-2 rounded-full transition-all border ${isDashboardOpen ? 'bg-cyan-500/20 border-cyan-500 text-cyan-400' : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'}`}
            title="System Dashboard"
          >
            <Activity size={18} />
          </button>
          {messages.length > 0 && (
            <button
              onClick={() => {
                if (confirm("Are you sure you want to clear the chat history?")) {
                  setMessages([]);
                  resetMJSession();
                }
              }}
              className="p-2 rounded-full bg-white/5 hover:bg-red-500/20 hover:text-red-400 transition-colors border border-white/10"
              title="Clear Chat History"
            >
              <Trash2 size={18} className="opacity-70" />
            </button>
          )}
          <button
            onClick={() => setIsMuted(!isMuted)}
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 transition-colors border border-white/10"
            title={isMuted ? "Unmute" : "Mute"}
          >
            {isMuted ? (
              <VolumeX size={18} className="opacity-70" />
            ) : (
              <Volume2 size={18} className="opacity-70" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content - Visualizer & Chat */}
      <main className="absolute inset-0 flex flex-row items-center justify-between w-full h-full z-10 overflow-hidden pt-20 pb-24 px-4 md:px-12 pointer-events-none">
        
        {/* Left Column: MJ Status */}
        <div className="flex w-[30%] lg:w-[25%] h-full flex-col justify-center gap-4 z-10">
          <div className="h-6">
            <AnimatePresence>
              {appState === "processing" && (
                <motion.div
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="flex items-center gap-2 text-cyan-300/80 text-sm md:text-base italic font-serif"
                >
                  <Loader2 size={16} className="animate-spin" />
                  Replying...
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Center Visualizer (Fixed Full Screen Background) */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0">
          <Visualizer state={appState} />
        </div>

        {/* Right Column: User Status */}
        <div className="flex w-[30%] lg:w-[25%] h-full flex-col justify-center gap-4 z-10">
          <div className="h-6 flex justify-end">
            <AnimatePresence>
              {appState === "listening" && (
                <motion.div
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  className="flex items-center gap-2 text-violet-300/80 text-sm md:text-base italic"
                >
                  <div className="w-2 h-2 rounded-full bg-violet-400 animate-pulse" />
                  Listening...
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

      </main>

      {/* Controls */}
      <footer className="absolute bottom-0 left-0 w-full flex flex-col items-center justify-center pb-6 md:pb-8 z-20 shrink-0 gap-4">
        <AnimatePresence>
          {showTextInput && (
            <motion.form 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              onSubmit={handleTextSubmit}
              className="w-full max-w-md flex items-center gap-2 bg-white/5 border border-white/10 rounded-full p-1 pl-4 backdrop-blur-md shadow-2xl"
            >
              <input 
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Type a message to MJ..."
                className="flex-1 bg-transparent border-none outline-none text-white placeholder:text-white/30 text-sm"
                autoFocus
              />
              <button 
                type="submit"
                disabled={!textInput.trim()}
                className="p-2 rounded-full bg-violet-500 hover:bg-violet-600 disabled:opacity-50 disabled:hover:bg-violet-500 transition-colors"
              >
                <Send size={16} />
              </button>
            </motion.form>
          )}
        </AnimatePresence>

        <div className="flex items-center gap-4">
          <button
            onClick={toggleListening}
            className={`
              group relative flex items-center gap-3 px-8 py-4 rounded-full font-medium tracking-wide transition-all duration-300 shadow-2xl
              ${
                isSessionActive
                  ? "bg-red-500/20 text-red-400 border border-red-500/50 hover:bg-red-500/30"
                  : "bg-white/10 text-white border border-white/20 hover:bg-white/20 hover:scale-105"
              }
            `}
          >
            {isSessionActive ? (
              <>
                <MicOff size={20} />
                <span>End Session</span>
              </>
            ) : (
              <>
                <Mic size={20} className="group-hover:animate-bounce" />
                <span>Start Session</span>
              </>
            )}
          </button>
          
          {!isSessionActive && (
            <button
              onClick={() => setShowTextInput(!showTextInput)}
              className="p-4 rounded-full bg-white/5 border border-white/10 hover:bg-white/10 transition-colors shadow-2xl"
              title="Type instead"
            >
              <Keyboard size={20} className="opacity-70" />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
