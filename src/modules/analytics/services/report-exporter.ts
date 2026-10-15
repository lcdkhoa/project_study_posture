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
    lines.push(`"Lệch vai (Nghiêng cột sống)",${session.violationsBreakdown.tiltCount}`);
    lines.push(`"Gù / Cúi gục đầu",${session.violationsBreakdown.slouchCount}`);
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
