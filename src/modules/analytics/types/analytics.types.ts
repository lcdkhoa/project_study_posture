export interface SessionStats {
  totalSeconds: number;
  badSeconds: number;
  alertCount: number;
  closeCount: number;
  tiltCount: number;
  slouchCount: number;
  postureSeconds: { close: number; tilt: number; slouch: number }; // Time each kind was present
}

export interface LogEntry {
  id: string;
  timestamp: string;
  message: string;
  type: 'info' | 'alert' | 'success';
}
