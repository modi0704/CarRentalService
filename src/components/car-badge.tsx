import type { Car } from "@/lib/cars/cars";
import { statuses } from "@/lib/cars/models";
import { Badge } from "./badge";

const looks = {
  available: { look: "green", icon: "check" },
  maintenance: { look: "yellow", icon: "wrench" },
  hidden: { look: "grey", icon: "hidden" },
} as const;

export function CarBadge({ car }: { car: Pick<Car, "status" | "archived_at"> }) {
  if (car.archived_at)
    return (
      <Badge look="white" icon="archive">
        Archived
      </Badge>
    );
  return <Badge {...looks[car.status]}>{statuses[car.status]}</Badge>;
}
