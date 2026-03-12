import { google } from 'googleapis';
import { createOAuth2Client } from '@/lib/google-auth';
import type { ClassroomCourse } from '@/types';

/** アクティブなClassroom一覧を取得（ページネーション対応） */
export async function getActiveClassrooms(accessToken: string): Promise<ClassroomCourse[]> {
  const auth = createOAuth2Client(accessToken);
  const classroom = google.classroom({ version: 'v1', auth });

  const courses: ClassroomCourse[] = [];
  let pageToken: string | undefined;

  do {
    const response = await classroom.courses.list({
      teacherId: 'me',
      courseStates: ['ACTIVE'],
      pageSize: 30,
      pageToken,
    });

    if (response.data.courses) {
      for (const c of response.data.courses) {
        courses.push({
          id: c.id || '',
          name: c.name || '',
          section: c.section || '',
          description: c.descriptionHeading || '',
        });
      }
    }

    pageToken = response.data.nextPageToken || undefined;
  } while (pageToken);

  // 日本語名でソート
  courses.sort((a, b) => a.name.localeCompare(b.name, 'ja'));

  return courses;
}

/** Classroomに下書き課題を作成 */
export async function createDraftAssignment(
  accessToken: string,
  courseId: string,
  title: string,
  formId: string,
  totalPoints: number
): Promise<{ courseworkId: string }> {
  const auth = createOAuth2Client(accessToken);
  const classroom = google.classroom({ version: 'v1', auth });

  const response = await classroom.courses.courseWork.create({
    courseId,
    requestBody: {
      title,
      description: 'Google Formsクイズに回答してください。\n全問回答したら「送信」を押してください。',
      workType: 'ASSIGNMENT',
      state: 'DRAFT',
      materials: [
        {
          link: {
            url: `https://docs.google.com/forms/d/${formId}/viewform`,
          },
        },
      ],
      maxPoints: totalPoints,
    },
  });

  return { courseworkId: response.data.id || '' };
}
