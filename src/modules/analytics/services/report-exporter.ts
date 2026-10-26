import type { SessionRecord } from '../../storage/types/storage.types.ts';

export class ReportExporter {
  /**
   * Generates a CSV string with UTF-8 BOM (\uFEFF) for Excel compatibility.
   */
  static exportToCsv(session: SessionRecord): string {
    const lines: string[] = [];

    // UTF-8 BOM
    lines.push('\uFEFF"BÁO CÁO GIÁM SÁT TƯ THẾ HỌC ĐƯỜNG (KHKT PRO)"');
    lines.push(`"Mã phiên:","${session.id}"`);
    lines.push(`"Tiêu đề:","${session.title}"`);
    lines.push(`"Chế độ:","${session.mode === 'personal' ? 'Cá nhân (1 HS)' : 'Lớp học (Nhiều HS)'}"`);
    if (session.cameraView) {
      lines.push(`"Vị trí camera:","${session.cameraView === 'side' ? 'Bên hông (đo góc theo độ)' : 'Chính diện'}"`);
    }
    lines.push(`"Thời gian bắt đầu:","${session.startTime}"`);
    lines.push(`"Thời gian kết thúc:","${session.endTime || ''}"`);
    lines.push(`"Tổng thời lượng (giây):",${session.totalSeconds}`);
    lines.push(`"Thời lượng ngồi chuẩn (giây):",${session.goodPostureSeconds}`);
    lines.push(`"Tỷ lệ ngồi chuẩn:","${session.goodPosturePercentage}%"`);
    lines.push(`"Tổng số lượt cảnh báo:",${session.totalAlerts}`);
    lines.push('');

    // Breakdown
    lines.push('"PHÂN LOẠI VI PHẠM","SỐ LẦN CẢNH BÁO"');
    lines.push(`"Ngồi quá gần màn hình",${session.violationsBreakdown.closeCount}`);
    lines.push(`"Lệch vai / nghiêng đầu",${session.violationsBreakdown.tiltCount}`);
    lines.push(`"Cúi đầu / gập người",${session.violationsBreakdown.slouchCount}`);
    lines.push('');

    // Exposure time: how long each unfavourable posture lasted
    if (session.postureSeconds) {
      const total = Math.max(1, session.totalSeconds);
      const pct = (s: number) => `${Math.round((s / total) * 100)}%`;
      lines.push('"THỜI GIAN Ở TƯ THẾ BẤT LỢI","GIÂY","TỶ LỆ PHIÊN"');
      lines.push(`"Ngồi quá gần màn hình",${session.postureSeconds.close},"${pct(session.postureSeconds.close)}"`);
      lines.push(`"Lệch vai / nghiêng đầu",${session.postureSeconds.tilt},"${pct(session.postureSeconds.tilt)}"`);
      lines.push(`"Cúi đầu / gập người",${session.postureSeconds.slouch},"${pct(session.postureSeconds.slouch)}"`);
      lines.push('');
    }

    if (session.screeningAdvice) {
      lines.push(`"LỜI KHUYÊN:","${session.screeningAdvice.replace(/"/g, '""')}"`);
      lines.push('');
    }

    lines.push(
      '"PHƯƠNG PHÁP:","Ngưỡng cúi cổ/gập thân theo thang RULA (McAtamney & Corlett, 1993); khoảng cách màn hình theo OSHA (50–100 cm); khoảng cách đo theo cỡ mống mắt ~11,7 mm (MediaPipe Iris). Các số đo là độ thay đổi so với tư thế ngồi thẳng lúc hiệu chuẩn. Ứng dụng không chẩn đoán bệnh cột sống. Nguồn: docs/references/nguon-khoa-hoc.html"'
    );
    lines.push('');

    // Student reports (Classroom mode)
    if (session.studentReports && session.studentReports.length > 0) {
      lines.push('"CHI TIẾT THEO HỌC SINH"');
      lines.push('"Mã HS","Họ và tên","Thời gian vi phạm (s)","Số lần cảnh báo"');
      for (const st of session.studentReports) {
        lines.push(`"${st.studentId}","${st.studentName}",${st.violationSeconds},${st.alertCount}`);
      }
      lines.push('');
    }

    // Logs
    if (session.logs && session.logs.length > 0) {
      lines.push('"NHẬT KÝ SỰ KIỆN"');
      lines.push('"Thời gian","Nội dung","Loại"');
      for (const log of session.logs) {
        lines.push(`"${log.timestamp}","${log.message}","${log.type}"`);
      }
    }

    return lines.join('\r\n');
  }

  /**
   * Generates formatted JSON string.
   */
  static exportToJson(session: SessionRecord): string {
    return JSON.stringify(session, null, 2);
  }

  /**
   * Browser-safe file download trigger.
   */
  static downloadFile(content: string, filename: string, mimeType: string): void {
    if (typeof window === 'undefined') return;

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}
