import path from 'node:path';
import { JsonFileAdapter } from '../adapters/json-file-adapter.ts';
import { resolveDataPath } from '../data-dir.ts';
import type { StudentProfile } from '../types/storage.types.ts';

export class StudentRepository {
  private customDir?: string;

  constructor(baseDir?: string) {
    this.customDir = baseDir;
  }

  private get baseDir(): string {
    return this.customDir ?? resolveDataPath('students');
  }

  private getClassFilePath(className: string): string {
    const safeName = className.replace(/[^a-zA-Z0-9_-]/g, '_');
    return path.join(this.baseDir, `${safeName}.json`);
  }

  async listStudents(className: string = 'default'): Promise<StudentProfile[]> {
    const filePath = this.getClassFilePath(className);
    return await JsonFileAdapter.readJson<StudentProfile[]>(filePath, []);
  }

  async saveStudent(student: StudentProfile): Promise<StudentProfile> {
    const className = student.className || 'default';
    const filePath = this.getClassFilePath(className);
    const students = await this.listStudents(className);

    const existingIndex = students.findIndex((s) => s.id === student.id);
    if (existingIndex >= 0) {
      students[existingIndex] = student;
    } else {
      students.push(student);
    }

    await JsonFileAdapter.writeJson<StudentProfile[]>(filePath, students);
    return student;
  }

  async deleteStudent(studentId: string, className: string = 'default'): Promise<boolean> {
    const filePath = this.getClassFilePath(className);
    const students = await this.listStudents(className);
    const filtered = students.filter((s) => s.id !== studentId);

    if (filtered.length !== students.length) {
      await JsonFileAdapter.writeJson<StudentProfile[]>(filePath, filtered);
      return true;
    }
    return false;
  }
}

export const defaultStudentRepo = new StudentRepository();
