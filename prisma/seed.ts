import "dotenv/config";
import { PrismaClient, Prisma, BranchCode, ServiceCategory, Role, PaymentMethod, PaymentVerificationStatus, BookingStatus, CalendarEventType, InventoryCategory, InventoryLogType, EditRequestStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import { eatSlotToUtc, getEthiopianCycleAtEat } from "../src/lib/ethiopian";
import { computeCommission } from "../src/lib/commission";

const prisma = new PrismaClient();
const DEMO_PASSWORD = "Ashara2026!";

// Minimal valid 1x1 PNG used as a demo bank-transfer screenshot.
const DEMO_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);

async function main() {
  console.log("Seeding Ashara Wellness...");

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  const [bole, kazanchis] = await Promise.all([
    prisma.branch.upsert({
      where: { code: BranchCode.FULL_SPA },
      update: {
        nameEn: "Ashara Wellness — Full Spa",
        nameAm: "አሻራ ዌልነስ — ሙሉ ስፓ",
        addressEn: "Cape Verde St, Addis Ababa",
        addressAm: "ኬፕ ቨርዴ ጎዳና፣ አዲስ አበባ",
        phone: "094 451 5052",
        openHour: 8.5,
        closeHour: 18,
        isActive: true,
      },
      create: {
        code: BranchCode.FULL_SPA,
        nameEn: "Ashara Wellness — Full Spa",
        nameAm: "አሻራ ዌልነስ — ሙሉ ስፓ",
        addressEn: "Cape Verde St, Addis Ababa",
        addressAm: "ኬፕ ቨርዴ ጎዳና፣ አዲስ አበባ",
        phone: "094 451 5052",
        openHour: 8.5,
        closeHour: 18,
      },
    }),
    prisma.branch.upsert({
      where: { code: BranchCode.REFLEXOLOGY_ONLY },
      update: {
        nameEn: "Ashara Reflexology Studio",
        nameAm: "አሻራ የሪፍሌክሶሎጂ ስቱዲዮ",
        addressEn: "Cape Verde St, Addis Ababa",
        addressAm: "ኬፕ ቨርዴ ጎዳና፣ አዲስ አበባ",
        phone: "094 451 5052",
        openHour: 8.5,
        closeHour: 18,
        isActive: true,
      },
      create: {
        code: BranchCode.REFLEXOLOGY_ONLY,
        nameEn: "Ashara Reflexology Studio",
        nameAm: "አሻራ የሪፍሌክሶሎጂ ስቱዲዮ",
        addressEn: "Cape Verde St, Addis Ababa",
        addressAm: "ኬፕ ቨርዴ ጎዳና፣ አዲስ አበባ",
        phone: "094 451 5052",
        openHour: 8.5,
        closeHour: 18,
      },
    }),
  ]);

  const serviceDefs: Array<{
    slug: string; nameEn: string; nameAm: string; descriptionEn: string; descriptionAm: string;
    category: ServiceCategory; durationMinutes: number; defaultCommissionPct: number; sortOrder: number; isActive?: boolean;
  }> = [
    // Physical Therapies (asharawellness.com)
    { slug: "physiotherapy-60", nameEn: "Physiotherapy", nameAm: "ፊዚዮቴራፒ", descriptionEn: "Targeted physical therapy to restore mobility, ease pain and support recovery through guided therapeutic movement.", descriptionAm: "እንቅስቃሴን ለማመልከት፣ ሕመምን ለመቀነስና ለማገገሚያ የሚረዳ የተዘጋጀ የእንቅስቃሴ ሕክምና።", category: ServiceCategory.PHYSICAL_THERAPY, durationMinutes: 60, defaultCommissionPct: 30, sortOrder: 1 },
    { slug: "sports-therapy-60", nameEn: "Sports Therapy", nameAm: "የስፖርት ሕክምና", descriptionEn: "Performance and recovery-focused therapy addressing muscle strain, flexibility and injury prevention.", descriptionAm: "የጡንቻ ውጥረትን፣ የንቅናት ችሎታንና የዕረፍት ማገገሚያን የሚያተኩር የስፖርት ሕክምና።", category: ServiceCategory.PHYSICAL_THERAPY, durationMinutes: 60, defaultCommissionPct: 30, sortOrder: 2 },
    { slug: "cupping-therapy-45", nameEn: "Cupping Therapy", nameAm: "የኩፒንግ ሕክምና", descriptionEn: "Traditional suction cup therapy that stimulates circulation, relieves deep tension and supports natural healing.", descriptionAm: "የደም ዝውውርን በማሳደግ የጡንቻ ውጥረትን የሚፈታ ባህላዊ የመጭመቂያ ሕክምና።", category: ServiceCategory.PHYSICAL_THERAPY, durationMinutes: 45, defaultCommissionPct: 30, sortOrder: 3 },
    // Massage Treatments (asharawellness.com)
    { slug: "hot-stone-therapy-75", nameEn: "Hot Stone Therapy", nameAm: "የሙቅ ድንጋይ ሕክምና", descriptionEn: "Smooth heated basalt stones melt away muscle tension and calm the nervous system for deep relaxation.", descriptionAm: "ሙቅ ድንጋዮች የጡንቻ ውጥረትን በመፍታት ጥልቅ ዘና ለመስጠት የሚረዱ ሕክምና።", category: ServiceCategory.MASSAGE, durationMinutes: 75, defaultCommissionPct: 30, sortOrder: 4 },
    { slug: "swedish-massage-60", nameEn: "Swedish Massage", nameAm: "ስዊድን ማሳጅ", descriptionEn: "Classic full-body massage with long, flowing strokes to improve circulation and induce total relaxation.", descriptionAm: "የደም ዝውውርን ለመሻሻልና ለሙሉ የሰውነት ዘና የሚረዳ የሰለጠነ ማሳጅ።", category: ServiceCategory.MASSAGE, durationMinutes: 60, defaultCommissionPct: 30, sortOrder: 5 },
    { slug: "deep-tissue-massage-60", nameEn: "Deep Tissue Massage", nameAm: "ዲፕ ቲሹ ማሳጅ", descriptionEn: "Slow, deliberate pressure targeting deeper muscle layers to release chronic tension and stiffness.", descriptionAm: "የረጅም ጊዜ የጡንቻ ውጥረትንና ጥረትን ለመፍታት የታለመ ጥልቅ ግፊት ማሳጅ።", category: ServiceCategory.MASSAGE, durationMinutes: 60, defaultCommissionPct: 35, sortOrder: 6 },
    { slug: "traditional-massage-60", nameEn: "Traditional Massage Techniques", nameAm: "የባህል የማሳጅ ዘዴዎች", descriptionEn: "Time-honoured traditional massage techniques that restore natural balance, comfort and vitality.", descriptionAm: "ሚዛንና ኃይልን ለመመለስ የሚረዱ የተላለፉ ባህላዊ የማሳጅ ዘዴዎች።", category: ServiceCategory.MASSAGE, durationMinutes: 60, defaultCommissionPct: 30, sortOrder: 7 },
    // Mind-Body Practices (asharawellness.com)
    { slug: "yoga-session-60", nameEn: "Yoga", nameAm: "ዮጋ", descriptionEn: "Guided postures, breathwork and mindful stillness to reconnect body and mind and spark inner balance.", descriptionAm: "ሰውነትንና አእምሮን ለማገናኘት የሚረዱ የተመራ የዮጋ እንቅስቃሴዎችና የመተንፈሻ ልምምዶች።", category: ServiceCategory.MIND_BODY, durationMinutes: 60, defaultCommissionPct: 25, sortOrder: 8 },
    { slug: "foot-reflexology-45", nameEn: "Foot Reflexology", nameAm: "የእግር ሪፍሌክሶሎጂ", descriptionEn: "Targeted pressure on reflex points of the feet to restore energy flow and relaxation throughout the body.", descriptionAm: "በእግር ላይ ያሉትን የሪፍሌክስ ነጥቦች በማነጣጠል ለሙሉ ሰውነት ዘና የሚረዳ ሕክምና።", category: ServiceCategory.REFLEXOLOGY, durationMinutes: 45, defaultCommissionPct: 35, sortOrder: 9 },
    { slug: "full-body-reflexology-60", nameEn: "Full Body Reflexology", nameAm: "የሙሉ ሰውነት ሪፍሌክሶሎጂ", descriptionEn: "Whole-body reflex point balancing that encourages natural healing and restores inner calm.", descriptionAm: "የሰውነቱን የሪፍሌክስ ነጥቦች በማመጣጠን የውስጥ ሰላምን የሚመልስ ሕክምና።", category: ServiceCategory.REFLEXOLOGY, durationMinutes: 60, defaultCommissionPct: 35, sortOrder: 10 },
    { slug: "eft-emotional-freedom-45", nameEn: "EFT (Emotional Freedom Techniques)", nameAm: "ኢሞሽናል ፍሪደም ቴክኒክስ (EFT)", descriptionEn: "Gentle tapping therapy combined with mindful focus to release emotional stress, anxiety and inner blockages.", descriptionAm: "የአእምሮ ውጥረትንና ጭንቀትን ለመፍታት የሚረዳ ለስላሳ የመታፈን (ታፕኒንግ) ልምምድና የስነ-ልቦና ትኩረት።", category: ServiceCategory.MIND_BODY, durationMinutes: 45, defaultCommissionPct: 25, sortOrder: 11 },
    // Supporting ERP add-on / retail / consumable items (not listed as core therapies)
    { slug: "aromatherapy-addon-15", nameEn: "Essential Oil Add-On", nameAm: "የአስፈላጊ ዘይት ተጨማሪ", descriptionEn: "Approved aromatic essential oil add-on to complement your session.", descriptionAm: "ክፍለ ጊዜዎን ለማሟያ የጸደቀ የአስፈላጊ ዘይት ተጨማሪ አገልግሎት።", category: ServiceCategory.ADDON, durationMinutes: 15, defaultCommissionPct: 25, sortOrder: 12 },
    { slug: "ashara-balm-50ml", nameEn: "Ashara Botanical Balm (50 ml)", nameAm: "የአሻራ የእፅዋት ቅባት (50 ሚሊ)", descriptionEn: "Botanical balm available for retail purchase at reception.", descriptionAm: "በመቀበያ ቦታ ለችርቻሮ ሽያጭ የሚገኝ የእፅዋት ቅባት።", category: ServiceCategory.RETAIL, durationMinutes: 0, defaultCommissionPct: 0, sortOrder: 13 },
    { slug: "massage-oil-consumable", nameEn: "Massage Oil (per session)", nameAm: "የማሳጅ ዘይት (በክፍለ ጊዜ)", descriptionEn: "Consumable oil tracked per treatment in inventory.", descriptionAm: "በእያንዳንዱ ሕክምና በእንቃንቱ የሚከታተል የሚጠቀም ዘይት።", category: ServiceCategory.CONSUMABLE, durationMinutes: 0, defaultCommissionPct: 0, sortOrder: 14 },
    // Retired placeholder from early demo — kept inactive for historical work-log integrity
    { slug: "herbal-tea-ritual-30", nameEn: "Herbal Tea Ritual (30 min)", nameAm: "የእፅዋት ሻይ ሥነ ሥርዓት (30 ደቂቃ)", descriptionEn: "Guided herbal tea ritual.", descriptionAm: "የእፅዋት ሻይ መስተንግዶ።", category: ServiceCategory.HOLISTIC, durationMinutes: 30, defaultCommissionPct: 25, sortOrder: 99, isActive: false },
  ];

  const services: Record<string, { id: string; category: ServiceCategory; durationMinutes: number }> = {};
  for (const s of serviceDefs) {
    const isActive = s.isActive ?? true;
    const rec = await prisma.service.upsert({
      where: { slug: s.slug },
      update: {
        nameEn: s.nameEn, nameAm: s.nameAm, descriptionEn: s.descriptionEn,
        descriptionAm: s.descriptionAm, category: s.category,
        durationMinutes: s.durationMinutes, defaultCommissionPct: s.defaultCommissionPct,
        sortOrder: s.sortOrder, isActive,
      },
      create: { ...s, isActive },
    });
    services[s.slug] = { id: rec.id, category: rec.category, durationMinutes: rec.durationMinutes };
  }

  const branchServiceDefs: Array<{
    branchId: string; slug: string; priceEtb: number; commissionPct: number;
    isApprovedAddOn?: boolean; isAvailable?: boolean;
  }> = [
    // Full Spa: complete physical therapy, massage and mind-body menu + approved add-ons
    { branchId: bole.id, slug: "physiotherapy-60", priceEtb: 2500, commissionPct: 30 },
    { branchId: bole.id, slug: "sports-therapy-60", priceEtb: 2800, commissionPct: 30 },
    { branchId: bole.id, slug: "cupping-therapy-45", priceEtb: 1800, commissionPct: 30 },
    { branchId: bole.id, slug: "hot-stone-therapy-75", priceEtb: 3800, commissionPct: 30 },
    { branchId: bole.id, slug: "swedish-massage-60", priceEtb: 2500, commissionPct: 30 },
    { branchId: bole.id, slug: "deep-tissue-massage-60", priceEtb: 3000, commissionPct: 35 },
    { branchId: bole.id, slug: "traditional-massage-60", priceEtb: 2200, commissionPct: 30 },
    { branchId: bole.id, slug: "yoga-session-60", priceEtb: 1500, commissionPct: 25 },
    { branchId: bole.id, slug: "foot-reflexology-45", priceEtb: 1800, commissionPct: 35 },
    { branchId: bole.id, slug: "full-body-reflexology-60", priceEtb: 2400, commissionPct: 35 },
    { branchId: bole.id, slug: "eft-emotional-freedom-45", priceEtb: 1800, commissionPct: 25 },
    { branchId: bole.id, slug: "aromatherapy-addon-15", priceEtb: 700, commissionPct: 25, isApprovedAddOn: true },
    { branchId: bole.id, slug: "ashara-balm-50ml", priceEtb: 900, commissionPct: 0 },
    { branchId: bole.id, slug: "massage-oil-consumable", priceEtb: 0, commissionPct: 0, isAvailable: false },
    // Reflexology Studio: strictly reflexology + approved branch add-ons
    { branchId: kazanchis.id, slug: "foot-reflexology-45", priceEtb: 1600, commissionPct: 35 },
    { branchId: kazanchis.id, slug: "full-body-reflexology-60", priceEtb: 2200, commissionPct: 35 },
    { branchId: kazanchis.id, slug: "aromatherapy-addon-15", priceEtb: 600, commissionPct: 25, isApprovedAddOn: true },
    { branchId: kazanchis.id, slug: "ashara-balm-50ml", priceEtb: 900, commissionPct: 0, isApprovedAddOn: true },
  ];

  // Hide any legacy branch offerings that are no longer on the menu (preserving historical bookings)
  const desiredPairs = new Set(branchServiceDefs.map((bs) => `${bs.branchId}:${services[bs.slug].id}`));
  const existingBranchServices = await prisma.branchService.findMany({
    where: { branchId: { in: [bole.id, kazanchis.id] } },
    select: { id: true, branchId: true, serviceId: true },
  });
  const staleBsIds = existingBranchServices
    .filter((row) => !desiredPairs.has(`${row.branchId}:${row.serviceId}`))
    .map((row) => row.id);
  if (staleBsIds.length > 0) {
    await prisma.branchService.updateMany({ where: { id: { in: staleBsIds } }, data: { isAvailable: false } });
  }

  for (const bs of branchServiceDefs) {
    await prisma.branchService.upsert({
      where: { branchId_serviceId: { branchId: bs.branchId, serviceId: services[bs.slug].id } },
      update: {
        priceEtb: new Prisma.Decimal(bs.priceEtb),
        commissionPct: new Prisma.Decimal(bs.commissionPct),
        isAvailable: bs.isAvailable ?? true,
        isApprovedAddOn: bs.isApprovedAddOn ?? false,
      },
      create: {
        branchId: bs.branchId,
        serviceId: services[bs.slug].id,
        priceEtb: new Prisma.Decimal(bs.priceEtb),
        commissionPct: new Prisma.Decimal(bs.commissionPct),
        isAvailable: bs.isAvailable ?? true,
        isApprovedAddOn: bs.isApprovedAddOn ?? false,
      },
    });
  }

  const userDefs = [
    { email: "manager@ashara.et", fullNameEn: "Selam Tesfaye", fullNameAm: "ሰላም ተስፋዬ", role: Role.MANAGER, branchId: null },
    { email: "accountant.spa@ashara.et", fullNameEn: "Hirut Bekele", fullNameAm: "ህሩት በቀለ", role: Role.ACCOUNTANT, branchId: bole.id },
    { email: "accountant.studio@ashara.et", fullNameEn: "Dawit Mekonnen", fullNameAm: "ዳዊት መኮንን", role: Role.ACCOUNTANT, branchId: kazanchis.id },
    { email: "reception.spa@ashara.et", fullNameEn: "Maya Alemu", fullNameAm: "ማያ አለሙ", role: Role.RECEPTIONIST, branchId: bole.id },
    { email: "reception.studio@ashara.et", fullNameEn: "Nadia Hassen", fullNameAm: "ናዲያ ሐሰን", role: Role.RECEPTIONIST, branchId: kazanchis.id },
    { email: "therapist.amina@ashara.et", fullNameEn: "Amina Mohammed", fullNameAm: "አሚና ሞሐመድ", role: Role.THERAPIST, branchId: bole.id },
    { email: "therapist.hana@ashara.et", fullNameEn: "Hana Girma", fullNameAm: "ሃና ግርማ", role: Role.THERAPIST, branchId: bole.id },
    { email: "therapist.selam@ashara.et", fullNameEn: "Selamawit Tadesse", fullNameAm: "ሰላማዊት ታደሰ", role: Role.THERAPIST, branchId: kazanchis.id },
    { email: "therapist.dawi@ashara.et", fullNameEn: "Dawi Lemma", fullNameAm: "ዳዊ ሌማ", role: Role.THERAPIST, branchId: kazanchis.id },
  ];

  const users: Record<string, { id: string; role: Role; branchId: string | null }> = {};
  for (const u of userDefs) {
    const rec = await prisma.user.upsert({
      where: { email: u.email },
      update: { fullNameEn: u.fullNameEn, fullNameAm: u.fullNameAm, role: u.role, branchId: u.branchId, isActive: true },
      create: { ...u, passwordHash },
    });
    users[u.email] = { id: rec.id, role: rec.role, branchId: rec.branchId };
  }

  const manager = users["manager@ashara.et"];
  const accBole = users["accountant.spa@ashara.et"];
  const recBole = users["reception.spa@ashara.et"];
  const amina = users["therapist.amina@ashara.et"];
  const hana = users["therapist.hana@ashara.et"];
  const selamT = users["therapist.selam@ashara.et"];
  const dawi = users["therapist.dawi@ashara.et"];

  // Sample bookings anchored to the current Ethiopian cycle (mid-month, deterministic EAT slots).
  const today = new Date();
  const ymd = new Date(today.getTime() + 3 * 3600_000).toISOString().slice(0, 10);
  const futureYmd = new Date(today.getTime() + 3 * 3600_000 + 86_400_000).toISOString().slice(0, 10);
  const pastYmd = new Date(today.getTime() + 3 * 3600_000 - 86_400_000).toISOString().slice(0, 10);

  const bookingDefs = [
    { reference: "ASH-SEED-1001", branchId: bole.id, serviceId: services["swedish-massage-60"].id, therapistId: amina.id, createdByUserId: recBole.id, guestName: "Liya Tsegaye", guestPhone: "+251 911 111 111", startAt: eatSlotToUtc(futureYmd, "10:00"), endAt: eatSlotToUtc(futureYmd, "11:00"), status: BookingStatus.CONFIRMED, source: "ONLINE" },
    { reference: "ASH-SEED-1002", branchId: bole.id, serviceId: services["deep-tissue-massage-60"].id, therapistId: hana.id, createdByUserId: recBole.id, guestName: "Yonas Kebede", guestPhone: "+251 911 222 222", startAt: eatSlotToUtc(futureYmd, "13:00"), endAt: eatSlotToUtc(futureYmd, "14:00"), status: BookingStatus.PENDING_PAYMENT, source: "ONLINE" },
    { reference: "ASH-SEED-1003", branchId: kazanchis.id, serviceId: services["foot-reflexology-45"].id, therapistId: selamT.id, createdByUserId: users["reception.studio@ashara.et"].id, guestName: "Ruth Girma", guestPhone: "+251 911 333 333", startAt: eatSlotToUtc(futureYmd, "11:00"), endAt: eatSlotToUtc(futureYmd, "11:45"), status: BookingStatus.CONFIRMED, source: "ONLINE" },
    { reference: "ASH-SEED-1004", branchId: bole.id, serviceId: services["swedish-massage-60"].id, therapistId: amina.id, createdByUserId: recBole.id, guestName: "Daniel Alemu", guestPhone: "+251 911 444 444", startAt: eatSlotToUtc(pastYmd, "10:00"), endAt: eatSlotToUtc(pastYmd, "11:00"), status: BookingStatus.COMPLETED, source: "WALK_IN" },
  ];

  const bookings: Record<string, { id: string }> = {};
  for (const b of bookingDefs) {
    const rec = await prisma.booking.upsert({
      where: { reference: b.reference },
      update: { status: b.status, therapistId: b.therapistId },
      create: b,
    });
    bookings[b.reference] = { id: rec.id };
  }

  const nowCycle = getEthiopianCycleAtEat(new Date());
  const completedAt = eatSlotToUtc(pastYmd, "11:00");
  const workLogPrice = 2500;
  const workLogPct = 30;
  const workLog = await prisma.serviceWorkLog.upsert({
    where: { bookingId: bookings["ASH-SEED-1004"].id },
    update: {},
    create: {
      branchId: bole.id,
      bookingId: bookings["ASH-SEED-1004"].id,
      serviceId: services["swedish-massage-60"].id,
      therapistId: amina.id,
      accountantId: accBole.id,
      completedAt,
      ethiopianYear: nowCycle.year,
      ethiopianMonth: nowCycle.month,
      priceEtb: new Prisma.Decimal(workLogPrice),
      commissionPct: new Prisma.Decimal(workLogPct),
      commissionAmount: new Prisma.Decimal(computeCommission(workLogPrice, workLogPct)),
      notes: "Seeded completed session",
    },
  });

  // Dispute loop demo: accountant proposes an offline-session correction, pending manager approval.
  const existingRequest = await prisma.workLogEditRequest.findFirst({
    where: { workLogId: workLog.id, status: EditRequestStatus.PENDING_MANAGER_APPROVAL },
  });
  if (!existingRequest) {
    const oldData = {
      priceEtb: workLogPrice,
      commissionPct: workLogPct,
      commissionAmount: computeCommission(workLogPrice, workLogPct),
      therapistId: amina.id,
      serviceId: services["swedish-massage-60"].id,
      notes: "Seeded completed session",
    };
    const newData = { ...oldData, priceEtb: 2800, notes: "Offline 10-minute extension confirmed by guest" };
    await prisma.workLogEditRequest.create({
      data: {
        workLogId: workLog.id,
        submittedById: accBole.id,
        status: EditRequestStatus.PENDING_MANAGER_APPROVAL,
        reason: "Therapist worked offline and extended the session by 10 minutes; guest confirmed the revised amount.",
        oldDataJson: oldData as Prisma.InputJsonValue,
        newDataJson: newData as Prisma.InputJsonValue,
      },
    });
  }

  // Unverified TRANSFER payment with an actual uploaded proof file.
  const proofKey = "transfer-proofs/seed/unverified-demo.png";
  const proofExists = await prisma.uploadedProof.findUnique({ where: { key: proofKey } });
  if (!proofExists) {
    const { getStorage } = await import("../src/lib/storage");
    await getStorage().put(proofKey, DEMO_PNG, "image/png");
    const payment = await prisma.payment.create({
      data: {
        branchId: bole.id,
        bookingId: bookings["ASH-SEED-1002"].id,
        recordedById: accBole.id,
        amountEtb: new Prisma.Decimal(3000),
        method: PaymentMethod.TRANSFER,
        screenshotKey: proofKey,
        screenshotMimeType: "image/png",
        verificationStatus: PaymentVerificationStatus.UNVERIFIED,
        reference: "CBE-SEED-5588",
        paidAt: new Date(),
      },
    });
    await prisma.uploadedProof.create({
      data: {
        key: proofKey,
        originalName: "bank-transfer-demo.png",
        mimeType: "image/png",
        sizeBytes: DEMO_PNG.length,
        branchId: bole.id,
        uploadedById: accBole.id,
        paymentId: payment.id,
      },
    });
  }

  // Calendar demo: approved personal booking blocks a future slot; pending day-off awaits manager.
  await prisma.staffCalendarEvent.createMany({
    data: [
      {
        branchId: bole.id,
        userId: amina.id,
        type: CalendarEventType.PERSONAL_BOOKING,
        approvalStatus: "APPROVED",
        title: "Personal appointment",
        startAt: eatSlotToUtc(futureYmd, "15:00"),
        endAt: eatSlotToUtc(futureYmd, "16:00"),
        approvedById: manager.id,
        approvedAt: new Date(),
        createdById: recBole.id,
      },
      {
        branchId: bole.id,
        userId: hana.id,
        type: CalendarEventType.DAY_OFF,
        approvalStatus: "PENDING_APPROVAL",
        title: "Day off request",
        startAt: eatSlotToUtc(futureYmd, "09:00"),
        endAt: eatSlotToUtc(futureYmd, "18:00"),
        createdById: recBole.id,
      },
      {
        branchId: kazanchis.id,
        userId: dawi.id,
        type: CalendarEventType.PERSONAL_BOOKING,
        approvalStatus: "APPROVED",
        title: "Personal block",
        startAt: eatSlotToUtc(ymd, "14:00"),
        endAt: eatSlotToUtc(ymd, "15:00"),
        approvedById: manager.id,
        approvedAt: new Date(),
        createdById: manager.id,
      },
    ],
  });

  // Inventory demo: retail + consumable items, including a low-stock item.
  const [balmBole, oilBole, teaBole, balmKaz] = await Promise.all([
    prisma.inventoryItem.upsert({
      where: { branchId_sku: { branchId: bole.id, sku: "ASH-BALM-50" } },
      update: {},
      create: { branchId: bole.id, sku: "ASH-BALM-50", nameEn: "Ashara Healing Balm 50ml", nameAm: "የአሻራ ፈውስ ቅባት 50ሚሊ", category: InventoryCategory.RETAIL, unit: "bottle", quantityOnHand: 12, reorderLevel: 5, unitCostEtb: 350 },
    }),
    prisma.inventoryItem.upsert({
      where: { branchId_sku: { branchId: bole.id, sku: "ASH-OIL-1L" } },
      update: {},
      create: { branchId: bole.id, sku: "ASH-OIL-1L", nameEn: "Massage Oil 1L", nameAm: "የማሳጅ ዘይት 1ሊትር", category: InventoryCategory.CONSUMABLE, unit: "bottle", quantityOnHand: 3, reorderLevel: 4, unitCostEtb: 850 },
    }),
    prisma.inventoryItem.upsert({
      where: { branchId_sku: { branchId: bole.id, sku: "ASH-TEA-HERB" } },
      update: {},
      create: { branchId: bole.id, sku: "ASH-TEA-HERB", nameEn: "Herbal Tea Blend", nameAm: "የእፅዋት ሻይ ድብልቅ", category: InventoryCategory.CONSUMABLE, unit: "pack", quantityOnHand: 20, reorderLevel: 6, unitCostEtb: 180 },
    }),
    prisma.inventoryItem.upsert({
      where: { branchId_sku: { branchId: kazanchis.id, sku: "ASH-BALM-50" } },
      update: {},
      create: { branchId: kazanchis.id, sku: "ASH-BALM-50", nameEn: "Ashara Healing Balm 50ml", nameAm: "የአሻራ ፈውስ ቅባት 50ሚሊ", category: InventoryCategory.RETAIL, unit: "bottle", quantityOnHand: 4, reorderLevel: 5, unitCostEtb: 350 },
    }),
  ]);

  const logCount = await prisma.inventoryLog.count({ where: { itemId: oilBole.id } });
  if (logCount === 0) {
    await prisma.inventoryLog.create({
      data: {
        branchId: bole.id,
        itemId: oilBole.id,
        recordedById: recBole.id,
        type: InventoryLogType.USED_FINISHED,
        quantity: 2,
        balanceAfter: 3,
        bookingId: bookings["ASH-SEED-1004"].id,
        note: "Consumed during seeded session",
      },
    });
    await prisma.inventoryLog.create({
      data: {
        branchId: bole.id,
        itemId: balmBole.id,
        recordedById: accBole.id,
        type: InventoryLogType.RESTOCK,
        quantity: 12,
        balanceAfter: 12,
        note: "Initial restock",
      },
    });
  }

  console.log("Seed complete.");
  console.log(`Branches: ${bole.code}, ${kazanchis.code}`);
  console.log(`Users: ${userDefs.length} (demo password: ${DEMO_PASSWORD})`);
  console.log(`Services: ${serviceDefs.length}, Inventory items: ${[balmBole, oilBole, teaBole, balmKaz].length}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
