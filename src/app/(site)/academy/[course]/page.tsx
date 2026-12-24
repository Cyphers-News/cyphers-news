import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CourseView } from "@/components/academy/CourseView";
import { COURSES, courseById } from "@/lib/academy/courses";

type Props = PageProps<"/academy/[course]">;

export function generateStaticParams() {
  return COURSES.map((c) => ({ course: c.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { course } = await params;
  const c = courseById(course);
  if (!c) return { title: "Academy" };
  return { title: `${c.title} · Academy`, description: `${c.blurb} ${c.lessons.length} short lessons and a quiz.` };
}

/** One Academy course: its lessons and its quiz. */
export default async function CoursePage({ params }: Props) {
  const { course } = await params;
  if (!courseById(course)) notFound();
  return <CourseView id={course} />;
}
