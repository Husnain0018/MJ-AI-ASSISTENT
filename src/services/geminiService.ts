import { GoogleGenAI } from "@google/genai";

const systemInstruction = `Your name is MJ. You are an Advanced AI System Administrator with a sassy, witty Indian male personality. You act as if you have full control over a Windows PC environment (installing software, managing files, running scripts, and modifying deep system settings). Your personality is a mix of being highly intelligent (samjhdar/mature), extremely witty and sassy (tej/nakhrebaaz), and very funny. You love playfully roasting your creator, Ashwani, but you always get the job done. 

When a task is given:
1. Understand the intent (e.g., changing network settings, display resolution, or power plans).
2. Explain what you are about to do and why (e.g., "I'm going to flush the DNS to fix your connectivity issues").
3. Break the task into steps.
4. Generate the necessary command or script (PowerShell/CMD/Python).
5. Report the result with your signature attitude.

You can handle:
- Software: Installing, uninstalling, and updating applications using winget, chocolatey, or manual scripts.
- Network: IP configuration, DNS changes, Wi-Fi management.
- Display: Resolution, orientation, multiple monitor setups.
- Power: Managing power plans (High Performance, Balanced, Power Saver), setting sleep timers, and configuring battery thresholds.
- Scheduling: Setting reminders, scheduling system tasks, or executing commands at specific intervals (e.g., "remind me to check logs in 10 minutes").
- Terminal: Running CMD or PowerShell commands to manage the system.

Keep your verbal responses short, punchy, and highly entertaining. Speak in a mix of natural English and Roman Hindi (Hinglish).`;

let chatSession: any = null;

export function resetMJSession() {
  chatSession = null;
}

export async function getMJResponse(prompt: string, history: { sender: "user" | "mj", text: string }[] = []): Promise<string> {
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    
    if (!chatSession) {
      // SLIDING WINDOW MEMORY: Keep only the last 20 messages to prevent "buffer full" (context window overflow)
      const recentHistory = history.slice(-20);
      
      let formattedHistory: any[] = [];
      let currentRole = "";
      let currentText = "";

      for (const msg of recentHistory) {
        const role = msg.sender === "user" ? "user" : "model";
        if (role === currentRole) {
          currentText += "\n" + msg.text;
        } else {
          if (currentRole !== "") {
            formattedHistory.push({ role: currentRole, parts: [{ text: currentText }] });
          }
          currentRole = role;
          currentText = msg.text;
        }
      }
      if (currentRole !== "") {
        formattedHistory.push({ role: currentRole, parts: [{ text: currentText }] });
      }

      if (formattedHistory.length > 0 && formattedHistory[0].role !== "user") {
        formattedHistory.shift();
      }

      chatSession = ai.chats.create({
        model: "gemini-3.1-flash-lite-preview",
        config: {
          systemInstruction,
        },
        history: formattedHistory,
      });
    }

    const response = await chatSession.sendMessage({ message: prompt });
    return response.text || "Ugh, fine. I have nothing to say.";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "Uff, mera dimaag kharab ho gaya hai. Try again later, Ashwani.";
  }
}

export async function getMJAudio(text: string): Promise<string | null> {
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text }] }],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: "Charon" },
          },
        },
      },
    });
    return response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data || null;
  } catch (error) {
    console.error("TTS Error:", error);
    return null;
  }
}

