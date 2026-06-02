export const requestNotificationPermission = async () => {
  if (!("Notification" in window)) {
    console.error("This browser does not support desktop notifications");
    return "unsupported";
  }
  const permission = await Notification.requestPermission();
  return permission;
};

export const notifyStaff = (title: string, body: string) => {
  if (typeof window !== "undefined" && Notification.permission === "granted") {
    new Notification(title, {
      body,
      icon: "/vite.svg",
      tag: "clinic-notification",
      requireInteraction: false,
    });
  }
};

// In-app toast notification (to be used with ToastContext)
export interface ToastNotification {
  type: "success" | "error" | "info" | "warning";
  message: string;
  duration?: number;
}

// Sound notification for urgent alerts
export const playNotificationSound = (type: "alert" | "success" = "alert") => {
  const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
  const oscillator = audioContext.createOscillator();
  const gainNode = audioContext.createGain();
  
  oscillator.connect(gainNode);
  gainNode.connect(audioContext.destination);
  
  if (type === "alert") {
    // High pitch alert sound
    oscillator.frequency.value = 1000;
    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.5);
  } else {
    // Softer success sound
    oscillator.frequency.value = 800;
    gainNode.gain.setValueAtTime(0.2, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.3);
  }
};

// Send notification with both sound and visual cue
export const sendNotification = (title: string, body: string, options?: { sound?: "alert" | "success"; type?: "in-app" | "out-app" | "both" }) => {
  const notificationType = options?.type || "both";
  const soundType = options?.sound || "alert";
  
  // Out-of-app push notification
  if (notificationType === "out-app" || notificationType === "both") {
    notifyStaff(title, body);
  }
  
  // Play notification sound
  if (soundType) {
    try {
      playNotificationSound(soundType);
    } catch (e) {
      console.warn("Could not play notification sound:", e);
    }
  }
};

// Initialize notification system on app load
export const initializeNotifications = async () => {
  if ("Notification" in window && Notification.permission === "default") {
    await requestNotificationPermission();
  }
};