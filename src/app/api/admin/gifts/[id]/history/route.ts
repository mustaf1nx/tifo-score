import { isAdminAuthenticated } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { giftStatuses, historySize, type GiftReport } from "@/lib/giftHistory";
import type { SheetData } from "write-excel-file";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthenticated())) return new Response(null, { status: 403 });
  const id = Number((await params).id);
  const search = new URL(request.url).searchParams;
  const page = Number(search.get("page") ?? 0);
  const status = search.get("status") || "";
  const term = (search.get("q") ?? "").trim();
  const excel = search.get("format") === "xlsx";
  if (
    !Number.isInteger(id) ||
    id < 1 ||
    id > 2147483647 ||
    !Number.isInteger(page) ||
    page < 0 ||
    page > 1000000 ||
    term.length > 100 ||
    (status && !Object.hasOwn(giftStatuses, status))
  )
    return new Response(null, { status: 400 });
  // Keep the counters and the selected rows on one database snapshot.
  const report = await queryOne<GiftReport>(
    `
 WITH orders AS (
 SELECT r.id,r.status,r.requested_at,r.issued_at,r.cancelled_at,r.issued_by,r.cancelled_by,r.charged_coins,
 u.full_name AS name,u.card_code AS card
 FROM gift_redemptions r JOIN users u ON u.id=r.user_id WHERE r.gift_id=$1
 ), filtered AS (
 SELECT * FROM orders WHERE ($2::text='' OR status=$2)
 AND ($3::text='' OR strpos(lower(name||' '||coalesce(card,'')),lower($3))>0)
 ), selected AS (
 SELECT * FROM filtered ORDER BY requested_at DESC,id DESC LIMIT $4 OFFSET $5
 )
 SELECT g.title,g.stock_qty AS stock,
 (SELECT count(*)::int FROM orders) total,
 (SELECT count(*)::int FROM orders WHERE status='requested') requested,
 (SELECT count(*)::int FROM orders WHERE status='issued') issued,
 (SELECT count(*)::int FROM orders WHERE status='cancelled') cancelled,
 (SELECT count(*)::int FROM filtered) matched,
 coalesce((SELECT json_agg(json_build_object(
 'id',s.id,'name',s.name,'card',s.card,'status',s.status,'coins',s.charged_coins,
 'ordered',to_char(s.requested_at AT TIME ZONE 'Asia/Almaty','YYYY-MM-DD HH24:MI:SS'),
 'issued',to_char(s.issued_at AT TIME ZONE 'Asia/Almaty','YYYY-MM-DD HH24:MI:SS'),
 'cancelled',to_char(s.cancelled_at AT TIME ZONE 'Asia/Almaty','YYYY-MM-DD HH24:MI:SS'),
 'actor',coalesce(s.issued_by,s.cancelled_by,l.created_by),'refund',l.points,
 'refunded',to_char(l.created_at AT TIME ZONE 'Asia/Almaty','YYYY-MM-DD HH24:MI:SS')
 ) ORDER BY s.requested_at DESC,s.id DESC)
 FROM selected s LEFT JOIN point_ledger l ON l.redemption_id=s.id AND l.type='gift_refund' AND l.voided_at IS NULL),'[]') entries
 FROM gifts g WHERE g.id=$1`,
    [id, status, term, excel ? null : historySize, excel ? 0 : page * historySize],
  );
  if (!report) return new Response(null, { status: 404 });
  const headers = { "Cache-Control": "private, no-store" };
  if (!excel) return Response.json(report, { headers });
  const { default: writeXlsx } = await import("write-excel-file/node");
  const title = (value: string) => [
    {
      type: String,
      value,
      span: 11,
      fontWeight: "bold" as const,
      color: "#FFF8EE",
      backgroundColor: "#18181B",
      height: 26,
      wrap: true,
    },
  ];
  const date = (s: string | null) =>
    s ? { type: Date, value: new Date(s.replace(" ", "T") + "Z"), format: "dd.mm.yyyy hh:mm:ss" } : null;
  const rows: SheetData = [
    title(report.title + " · Время Алматы"),
    title(
      "Всего заявок " +
        report.total +
        "     Ожидают " +
        report.requested +
        "     Выдано " +
        report.issued +
        "     Отменено " +
        report.cancelled +
        "     Остаток " +
        (report.stock ?? "без лимита"),
    ),
    title(
      "В выгрузке " +
        report.matched +
        " · " +
        (status ? giftStatuses[status as keyof typeof giftStatuses] : "Все статусы") +
        (term ? " · Поиск " + term : ""),
    ),
    [
      "Заявка",
      "Болельщик",
      "Карта",
      "Заявка от",
      "Статус",
      "Выдано",
      "Отменено",
      "Сотрудник",
      "Списано, Tifo Coins",
      "Возвращено, Tifo Coins",
      "Дата возврата",
    ].map((value) => ({
      type: String,
      value,
      fontWeight: "bold",
      backgroundColor: "#FF702D",
      height: 23,
    })),
    ...report.entries.map((e) => [
      { value: e.id },
      { type: String, value: e.name },
      { type: String, value: e.card ?? "" },
      date(e.ordered),
      {
        value: giftStatuses[e.status],
        color: e.status === "issued" ? "#00734E" : e.status === "cancelled" ? "#A83827" : "#925100",
      },
      date(e.issued),
      e.status === "cancelled" && !e.cancelled ? { value: "Дата не сохранена" } : date(e.cancelled),
      { type: String, value: e.actor ?? "" },
      { value: e.coins ?? 0 },
      { value: e.refund ?? 0 },
      date(e.refunded),
    ]),
  ];
  const file = await writeXlsx(rows, {
    buffer: true,
    sheet: "История подарка",
    stickyRowsCount: 4,
    columns: [12, 34, 17, 24, 17, 24, 24, 23, 24, 28, 24].map((width) => ({ width })),
  });
  return new Response(new Uint8Array(file), {
    headers: {
      ...headers,
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="tifo-gift-' + id + '.xlsx"',
    },
  });
}
