'use client';

import { useEffect, useState } from 'react';
import type { ClassroomCourse, ClassroomSelection } from '@/types';

interface Props {
  onSelectionChange: (selected: ClassroomSelection[]) => void;
}

export function ClassroomList({ onSelectionChange }: Props) {
  const [courses, setCourses] = useState<ClassroomCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetchClassrooms();
  }, []);

  async function fetchClassrooms() {
    try {
      const res = await fetch('/api/classrooms');
      const data = await res.json();
      if (!data.success) {
        setError(data.error);
        return;
      }
      setCourses(data.data);
    } catch {
      setError('Classroom一覧の取得に失敗しました');
    } finally {
      setLoading(false);
    }
  }

  function toggleCourse(course: ClassroomCourse) {
    const newSelected = new Set(selected);
    if (newSelected.has(course.id)) {
      newSelected.delete(course.id);
    } else {
      newSelected.add(course.id);
    }
    setSelected(newSelected);

    const selectedCourses = courses
      .filter((c) => newSelected.has(c.id))
      .map((c) => ({ id: c.id, name: c.name }));
    onSelectionChange(selectedCourses);
  }

  if (loading) {
    return (
      <div className="classroom-list">
        <div className="classroom-loading">Classroom一覧を読み込み中...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="classroom-list">
        <div className="classroom-error">{error}</div>
      </div>
    );
  }

  if (courses.length === 0) {
    return (
      <div className="classroom-list">
        <div className="classroom-loading">担当しているアクティブなClassroomがありません。</div>
      </div>
    );
  }

  return (
    <div className="classroom-list">
      {courses.map((course) => (
        <div key={course.id} className="classroom-item" onClick={() => toggleCourse(course)}>
          <input
            type="checkbox"
            checked={selected.has(course.id)}
            onChange={() => toggleCourse(course)}
            onClick={(e) => e.stopPropagation()}
          />
          <label>
            {course.name}
            {course.section && <span className="classroom-section">— {course.section}</span>}
          </label>
        </div>
      ))}
    </div>
  );
}
