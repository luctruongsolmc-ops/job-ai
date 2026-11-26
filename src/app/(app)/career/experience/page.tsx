import Link from 'next/link';
import { ArrowLeft, Briefcase, FolderGit2, GraduationCap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { loadCareerStore } from '@/modules/career/career-service';

export default function CareerExperiencePage() {
  const store = loadCareerStore();
  const { profile } = store;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Nhật ký Kinh nghiệm Làm việc & Dự án Chuyên môn
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Tổng số năm kinh nghiệm đã xác nhận:{' '}
            <strong>{profile.total_experience_years} năm</strong> • Cấp bậc:{' '}
            <strong>{profile.current_seniority}</strong>
          </p>
        </div>
        <Link href="/career/profile">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Chỉnh sửa trên Hồ sơ
          </Button>
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Briefcase className="h-5 w-5 text-blue-600" />
              Lịch sử Kinh nghiệm Làm việc ({profile.experience_entries.length})
            </CardTitle>
            <CardDescription>
              Dùng để đối chiếu số năm kinh nghiệm và cấp bậc với yêu cầu JD.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {profile.experience_entries.map((exp, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900">
                    {exp.roleTitle}
                  </span>
                  <Badge variant="blue">{exp.startDate}</Badge>
                </div>
                <p className="mt-1 font-semibold text-slate-700">
                  {exp.company}
                </p>
                <p className="mt-2 text-slate-600 leading-relaxed">
                  {exp.summary}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FolderGit2 className="h-5 w-5 text-blue-600" />
                Dự án Đã Thực hiện ({profile.project_entries.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {profile.project_entries.map((proj, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 p-4 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      {proj.name}
                    </span>
                    <Badge variant="outline">{proj.role}</Badge>
                  </div>
                  <p className="mt-1.5 text-slate-600">{proj.description}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-blue-600" />
                Trình độ Học vấn ({profile.education_entries.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {profile.education_entries.map((edu, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 p-4 text-xs"
                >
                  <p className="font-bold text-slate-900">{edu.institution}</p>
                  <p className="mt-1 text-slate-600">
                    {edu.degree} • {edu.major}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
