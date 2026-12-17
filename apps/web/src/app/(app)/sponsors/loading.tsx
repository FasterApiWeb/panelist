import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function SponsorsLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading sponsors">
      <div className="space-y-2">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <Skeleton className="h-8 w-full sm:max-w-sm rounded-lg" />
        <Skeleton className="h-8 w-40 rounded-lg" />
      </div>

      <div className="space-y-4">
        <Skeleton className="h-6 w-52" />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Card key={idx}>
              <CardHeader className="space-y-2">
                <div className="flex gap-2">
                  <Skeleton className="h-5 w-20 rounded-4xl" />
                  <Skeleton className="h-5 w-16 rounded-4xl" />
                </div>
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-full rounded-lg" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
