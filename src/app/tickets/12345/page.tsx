interface Props {
  params: { id: string }
}

export default function TicketDetail({ params }: Props) {
  return <h1>工單詳情：{params.id}</h1>;
}