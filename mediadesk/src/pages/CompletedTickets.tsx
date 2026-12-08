import { useProfile } from "@/contexts/AuthContext";
import TicketList from "@/pages/TicketList";

export default function CompletedTickets() {
  const profile = useProfile();
  return (
    <TicketList
      scope={profile.role === "administrator" ? "all" : "mine"}
      title="Completed Tickets"
      subtitle="Find resolved requests and review their completion history."
      initialStatus="completed"
    />
  );
}
