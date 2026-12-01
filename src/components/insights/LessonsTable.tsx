import { GraduationCap } from "lucide-react";

import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Section } from "@/components/ui/section";
import type { LessonLearned } from "@/modules/ai/insights";

const STATUS: Record<LessonLearned["status"], { label: string; tone: BadgeTone }> = {
  missing: { label: "Not in Place", tone: "error" },
  partial: { label: "Partly in Place", tone: "warning" },
  in_place: { label: "In Place", tone: "good" },
};

export default function LessonsTable({ lessons }: { lessons: LessonLearned[] }) {
  const order = { missing: 0, partial: 1, in_place: 2 };
  const sorted = [...lessons].sort((a, b) => order[a.status] - order[b.status]);

  return (
    <Section
      icon={<GraduationCap className="size-4" />}
      title="Lessons Learned & Next Actions"
      description="“Not in place” means no long-term resolution in the report covers it yet."
      bodyClassName="p-0"
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-6 py-3 font-medium">Lesson</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Owner</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {sorted.map((lesson, i) => (
              <tr key={i} className="align-top">
                <td className="px-6 py-3">
                  <p className="font-medium text-zinc-800">{lesson.lesson}</p>
                  {lesson.evidence && <p className="mt-1 text-xs text-zinc-500">{lesson.evidence}</p>}
                </td>
                <td className="px-4 py-3 text-zinc-700">{lesson.action}</td>
                <td className="whitespace-nowrap px-4 py-3 text-zinc-600">{lesson.owner}</td>
                <td className="px-4 py-3">
                  <Badge tone={STATUS[lesson.status].tone}>{STATUS[lesson.status].label}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
