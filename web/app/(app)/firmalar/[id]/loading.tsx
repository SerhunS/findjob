import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return <PageSkeleton filter={false} rows={3} />;
}
