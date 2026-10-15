export interface SessionStats {
  totalSeconds: number;
  badSeconds: number;
  alertCount: number;
  closeCount: number;
  tiltCount: number;
  slouchCount: number;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  message: string;
  type: 'info' | 'alert' | 'success';
}
