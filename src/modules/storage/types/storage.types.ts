import type { PostureThresholds } from '../../posture/types/posture.types.ts';
import type { CameraView } from '../../vision/types/vision.types.ts';

export interface SystemSettings {
  thresholds: PostureThresholds; // Ngưỡng cảnh báo (nguồn từng ngưỡng: posture-science.ts)
  cameraView: CameraView;        // Camera đặt chính diện hay bên hông
  detectionDelaySeconds: number; // Độ trễ xác nhận vi phạm (2, 3, 5s)
  soundAlertEnabled: boolean;    // Bật/tắt âm thanh cảnh báo
  speechAlertEnabled: boolean;   // Bật/tắt giọng đọc tiếng Việt
  mirrorCamera: boolean;         // Trạng thái lật gương camera
  alertVolume: number;           // Âm lượng cảnh báo (0 - 1)
  cameraFacing: 'user' | 'environment'; // Camera trước / sau
  cameraDeviceId?: string;       // Webcam đã chọn (laptop có nhiều camera)
  largeView: boolean;            // Bố cục khung camera lớn
  cameraFocalRatio?: number | null; // Tiêu cự camera / bề rộng ảnh, đo bằng thước (không phụ thuộc độ phân giải)
  personalBaseline?: SavedBaseline | null; // Tư thế chuẩn đã hiệu chuẩn (chế độ Cá nhân)
}

export interface SavedBaseline {
  view: CameraView;
  shoulderWidth: number;
  neckVerticalRatio: number;
  tiltOffsetDeg: number;
  headTiltOffsetDeg?: number;
  neckAngleDeg?: number;
  trunkAngleDeg?: number;
  eyeDistanceCm?: number;
  calibratedAt: string;
}

export interface SessionRecord {
  id: string;                    // UUID hoặc timestamp id
  mode: 'personal' | 'classroom';// Chế độ giám sát
  title: string;                 // Tên phiên (vd: "Góc học tập - Toán", "Lớp 10A1 - Tiết 3")
  startTime: string;             // ISO Timestamp
  endTime?: string;              // ISO Timestamp
  totalSeconds: number;          // Tổng thời lượng phiên (giây)
  goodPostureSeconds: number;    // Thời lượng ngồi chuẩn (giây)
  goodPosturePercentage: number; // Tỷ lệ ngồi chuẩn (0 - 100%)
  totalAlerts: number;           // Tổng số lần kích hoạt cảnh báo
  violationsBreakdown: {
    closeCount: number;          // Số lần cúi quá gần
    tiltCount: number;           // Số lần vẹo vai
    slouchCount: number;         // Số lần cúi đầu / gập người
  };
  cameraView?: CameraView;       // Vị trí camera trong phiên
  postureSeconds?: {             // Tổng thời gian (giây) có từng loại tư thế bất lợi
    close: number;
    tilt: number;
    slouch: number;
  };
  screeningAdvice?: string;      // Lời khuyên khám sàng lọc (không phải chẩn đoán)
  studentReports?: {             // Dành cho chế độ lớp học
    studentId: string;
    studentName: string;
    violationSeconds: number;
    alertCount: number;
  }[];
  logs: {
    timestamp: string;
    message: string;
    type: 'info' | 'alert' | 'success';
  }[];
}

export type SessionSummary = Pick<
  SessionRecord,
  'id' | 'mode' | 'title' | 'startTime' | 'endTime' | 'totalSeconds' | 'goodPosturePercentage' | 'totalAlerts'
>;

export interface StudentProfile {
  id: string;                    // Mã học sinh (vd: "HS01")
  name: string;                  // Họ và tên (vd: "Nguyễn Văn A")
  className: string;             // Lớp (vd: "10A1")
  seatIndex?: number;            // Vị trí bàn từ trái qua phải (1, 2, ...)
  notes?: string;                // Ghi chú về thị lực, cột sống
}
