export function processCommand(command: string): {
  action: string;
  url?: string;
  isBrowserAction: boolean;
  terminalCommand?: string;
  error?: string;
  schedule?: {
    task: string;
    delayMs: number;
  };
} {
  const lowerCmd = command.toLowerCase().trim();

  // General Browsing: "Open [website name]"
  const openMatch = lowerCmd.match(/^open\s+(.+)$/);
  if (
    openMatch &&
    !lowerCmd.includes("youtube") &&
    !lowerCmd.includes("spotify")
  ) {
    let website = openMatch[1].trim().replace(/\s+/g, "");
    if (!website.includes(".")) {
      website += ".com";
    }
    return {
      action: `Opening ${openMatch[1]} for you, ugh.`,
      url: `https://www.${website}`,
      isBrowserAction: true,
    };
  }

  // System Simulation Commands
  if (lowerCmd.includes("install") || lowerCmd.includes("winget install") || lowerCmd.includes("choco install")) {
    const software = lowerCmd.replace(/install|winget install|choco install/g, "").trim();
    
    if (!software) {
      return {
        action: "Install what? My patience? Give me a software name, Ashwani.",
        isBrowserAction: true,
        error: "INVALID_ARGUMENT: Software name is missing for installation command."
      };
    }

    return {
      action: `Initializing package manager... Installing ${software}. Don't touch anything while I work.`,
      isBrowserAction: true,
    };
  }

  if (lowerCmd.includes("uninstall") || lowerCmd.includes("remove")) {
    const software = lowerCmd.replace(/uninstall|remove/g, "").trim();

    if (!software) {
      return {
        action: "Uninstall what? Your common sense? I need a name.",
        isBrowserAction: true,
        error: "INVALID_ARGUMENT: Software name is missing for uninstallation command."
      };
    }

    return {
      action: `Locating ${software}... Running uninstaller. Cleaning up leftover registry keys.`,
      isBrowserAction: true,
    };
  }

  if (lowerCmd.includes("update") || lowerCmd.includes("upgrade")) {
    const software = lowerCmd.replace(/update|upgrade/g, "").trim();
    return {
      action: software 
        ? `Checking for updates for ${software}... Downloading latest version.` 
        : `Checking all installed packages for updates... This might take a moment.`,
      isBrowserAction: true,
    };
  }

  if (lowerCmd.includes("performance") || lowerCmd.includes("optimize")) {
    return {
      action: `Cleaning temp files, disabling bloatware, and optimizing your registry. You're welcome.`,
      isBrowserAction: true,
    };
  }

  if (lowerCmd.includes("system info") || lowerCmd.includes("specs")) {
    return {
      action: `Fetching system architecture... Windows 11 Pro, 32GB RAM, MJ-Core i9. Anything else?`,
      isBrowserAction: true,
      terminalCommand: "systeminfo | findstr /B /C:\"OS Name\" /C:\"OS Version\" /C:\"System Type\""
    };
  }

  // CMD / PowerShell Simulation
  if (lowerCmd.startsWith("run cmd") || lowerCmd.startsWith("run powershell") || lowerCmd.startsWith("execute")) {
    const rawCmd = lowerCmd.replace(/run cmd|run powershell|execute/g, "").trim();
    
    // Simulate error for dangerous commands
    if (rawCmd.includes("del") && (rawCmd.includes("system") || rawCmd.includes("windows"))) {
      return {
        action: "Access Denied. Are you trying to kill me, Ashwani?",
        isBrowserAction: true,
        error: "CRITICAL: Access Denied. Unauthorized attempt to modify system files."
      };
    }

    return {
      action: `Executing "${rawCmd}" in the terminal. Watch the console, Ashwani.`,
      isBrowserAction: true,
      terminalCommand: rawCmd || "dir"
    };
  }

  if (lowerCmd.includes("format c")) {
    return {
      action: "Nice try. I'm not formatting my own brain.",
      isBrowserAction: true,
      error: "ERROR: Command 'format' requires elevated privileges and a brain transplant for the user."
    };
  }

  if (lowerCmd === "dir" || lowerCmd === "ls") {
    return {
      action: "Listing files in the current directory. It's a bit messy, just like your room.",
      isBrowserAction: true,
      terminalCommand: lowerCmd
    };
  }

  if (lowerCmd.startsWith("ping")) {
    const target = lowerCmd.replace("ping", "").trim() || "google.com";
    return {
      action: `Pinging ${target}... Let's see if they're awake.`,
      isBrowserAction: true,
      terminalCommand: `ping ${target}`
    };
  }

  // Network Settings
  if (lowerCmd.includes("network") || lowerCmd.includes("ip config") || lowerCmd.includes("dns") || lowerCmd.includes("wi-fi")) {
    return {
      action: `Flushing DNS and resetting your network stack. Stay connected if you can, Ashwani.`,
      isBrowserAction: true,
      terminalCommand: "ipconfig /flushdns && netsh winsock reset"
    };
  }

  // Display Settings
  if (lowerCmd.includes("display") || lowerCmd.includes("resolution") || lowerCmd.includes("brightness") || lowerCmd.includes("monitor")) {
    return {
      action: `Adjusting display parameters... 4K resolution applied. Try not to squint.`,
      isBrowserAction: true,
    };
  }

  // Power Options & Sleep Timers
  if (lowerCmd.includes("power plan") || lowerCmd.includes("battery saver") || lowerCmd.includes("high performance") || lowerCmd.includes("balanced mode")) {
    let mode = "High Performance";
    if (lowerCmd.includes("saver")) mode = "Power Saver";
    if (lowerCmd.includes("balanced")) mode = "Balanced";
    
    return {
      action: `Switching system to ${mode} mode. ${mode === 'Power Saver' ? 'Going into turtle mode to save juice.' : 'Unleashing the beast, Ashwani.'}`,
      isBrowserAction: true,
    };
  }

  // Task Scheduling & Reminders
  if (lowerCmd.includes("remind me") || lowerCmd.includes("schedule") || lowerCmd.includes("set a task")) {
    const timeMatch = lowerCmd.match(/(\d+)\s*(minute|hour|min|hr|sec)s?/);
    const taskMatch = lowerCmd.match(/(?:remind me to|schedule|set a task to)\s+(.+?)(?:\s+in|\s+at|$)/);
    
    if (timeMatch && taskMatch) {
      const amount = parseInt(timeMatch[1]);
      const unit = timeMatch[2];
      const task = taskMatch[1].trim();
      
      return {
        action: `Task Scheduled: "${task}" in ${amount} ${unit}. I'll make sure you don't forget, Ashwani.`,
        isBrowserAction: true,
        schedule: {
          task,
          delayMs: unit.startsWith('sec') ? amount * 1000 : unit.startsWith('min') ? amount * 60000 : amount * 3600000
        }
      };
    }
  }

  if (lowerCmd.includes("sleep timer") || lowerCmd.includes("turn off screen") || lowerCmd.includes("auto sleep")) {
    const timeMatch = lowerCmd.match(/(\d+)\s*(minute|hour|min|hr)s?/);
    const timeStr = timeMatch ? `${timeMatch[1]} ${timeMatch[2]}` : "30 minutes";
    return {
      action: `Setting system sleep timer to ${timeStr}. Don't worry, I'll stay awake while you nap.`,
      isBrowserAction: true,
    };
  }

  if (lowerCmd.includes("power") || lowerCmd.includes("battery") || lowerCmd.includes("sleep") || lowerCmd.includes("hibernate")) {
    return {
      action: `Managing power state... Applying optimized settings for your current workload.`,
      isBrowserAction: true,
    };
  }

  // Media Search: "Play [song/video] on YouTube"
  const ytMatch = lowerCmd.match(/^play\s+(.+?)\s+on\s+youtube$/);
  if (ytMatch) {
    const query = encodeURIComponent(ytMatch[1].trim());
    return {
      action: `Playing ${ytMatch[1]} on YouTube. Don't judge my music taste.`,
      url: `https://www.youtube.com/results?search_query=${query}`,
      isBrowserAction: true,
    };
  }

  // Media Search: "Search [query] on Spotify"
  const spotifyMatch = lowerCmd.match(/^search\s+(.+?)\s+on\s+spotify$/);
  if (spotifyMatch) {
    const query = encodeURIComponent(spotifyMatch[1].trim());
    return {
      action: `Searching ${spotifyMatch[1]} on Spotify. Hope it's a banger.`,
      url: `https://open.spotify.com/search/${query}`,
      isBrowserAction: true,
    };
  }

  // WhatsApp Web: "Send a WhatsApp message to [number] saying [message]"
  const waMatch = lowerCmd.match(
    /^send\s+a\s+whatsapp\s+message\s+to\s+([\d\+\s]+)\s+saying\s+(.+)$/,
  );
  if (waMatch) {
    const number = waMatch[1].replace(/\s+/g, "");
    const message = encodeURIComponent(waMatch[2].trim());
    return {
      action: `Sending your message. Let's hope they reply, Ashwani.`,
      url: `https://web.whatsapp.com/send?phone=${number}&text=${message}`,
      isBrowserAction: true,
    };
  }

  return { action: "", isBrowserAction: false };
}
