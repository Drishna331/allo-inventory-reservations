import { ReservationView } from "@/components/ReservationView";

type Props = {
  params: { id: string };
};

export default function ReservationPage({ params }: Props) {
  return <ReservationView id={params.id} />;
}
