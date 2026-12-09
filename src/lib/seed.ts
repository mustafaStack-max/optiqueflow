import { db } from '@/lib/db'
import { hashPassword } from '@/lib/auth'

/**
 * تهيئة أولية عند أول تشغيل — تنشئ المحل والحسابات وكتالوج عينة.
 * تُستدعى فقط إذا لم يوجد أي مستخدم. لا تلمس بيانات موجودة أبداً.
 */
export async function ensureSeed(): Promise<void> {
  const count = await db.user.count()
  if (count > 0) return

  const tenant = await db.tenant.create({
    data: {
      name: 'Optique Casa Vision',
      slug: 'optique-casa-vision',
      status: 'TRIAL',
      defaultLocale: 'ar',
    },
  })

  const store = await db.store.create({
    data: {
      tenantId: tenant.id,
      name: 'Optique Casa Vision',
      phone: '+212 522 000 000',
      address: 'شارع محمد الخامس، الدار البيضاء',
    },
  })

  await db.tenantSetting.create({
    data: { tenantId: tenant.id },
  })

  const users: { username: string; fullName: string; role: string; password: string }[] = [
    { username: 'owner', fullName: 'المالك', role: 'OWNER', password: 'owner123' },
    { username: 'manager', fullName: 'مدير المحل', role: 'MANAGER', password: 'manager123' },
    { username: 'optician', fullName: 'البصرياتي', role: 'OPTICIAN', password: 'optician123' },
    { username: 'cashier', fullName: 'أمين الصندوق', role: 'CASHIER', password: 'cashier123' },
    { username: 'viewer', fullName: 'قارئ التقارير', role: 'VIEWER', password: 'viewer123' },
  ]

  for (const u of users) {
    const user = await db.user.create({
      data: {
        username: u.username,
        fullName: u.fullName,
        passwordHash: hashPassword(u.password),
      },
    })
    await db.storeUser.create({
      data: {
        tenantId: tenant.id,
        storeId: store.id,
        userId: user.id,
        role: u.role,
      },
    })
  }

  // ===== كتالوج عينة لمحل بصريات مغربي (أسعار MAD بالسنتيم) =====
  const cats = await Promise.all(
    [
      { name: 'Montures', code: 'MONT' },
      { name: 'Solaires', code: 'SOL' },
      { name: 'Verres', code: 'VER' },
      { name: 'Lentilles', code: 'LEN' },
      { name: 'Accessoires', code: 'ACC' },
      { name: 'Prestations', code: 'SRV' },
    ].map((c) => db.category.create({ data: { tenantId: tenant.id, ...c } }))
  )
  const catByCode = Object.fromEntries(cats.map((c) => [c.code!, c.id]))

  const brands = await Promise.all(
    ['Ray-Ban', 'Essilor', 'Zeiss', 'Hoya', 'Biofinity', 'Acuvue', 'Rodenstock', 'Persol'].map((name) =>
      db.brand.create({ data: { tenantId: tenant.id, name } })
    )
  )
  const brandByName = Object.fromEntries(brands.map((b) => [b.name, b.id]))

  const products: {
    sku: string; name: string; type: string; cat: string; brand?: string
    purchase: number; selling: number; reorder?: number; track?: boolean; barcode?: string
  }[] = [
    { sku: 'FR-RB5154', name: 'إطار Ray-Ban RB5154', type: 'FRAME', cat: 'MONT', brand: 'Ray-Ban', purchase: 45000, selling: 89000, reorder: 2, barcode: '8052891234567' },
    { sku: 'FR-RB6428', name: 'إطار Ray-Ban RB6428', type: 'FRAME', cat: 'MONT', brand: 'Ray-Ban', purchase: 48000, selling: 95000, reorder: 2 },
    { sku: 'FR-POL8053', name: 'إطار Persol PO8053', type: 'FRAME', cat: 'MONT', brand: 'Persol', purchase: 52000, selling: 105000, reorder: 1 },
    { sku: 'FR-BAS001', name: 'إطار اقتصادي أسود', type: 'FRAME', cat: 'MONT', purchase: 8000, selling: 19000, reorder: 5, barcode: '6111234567890' },
    { sku: 'SG-RB4264', name: 'نظارة شمسية Ray-Ban RB4264', type: 'SUNGLASSES', cat: 'SOL', brand: 'Ray-Ban', purchase: 55000, selling: 115000, reorder: 2, barcode: '8052892345678' },
    { sku: 'SG-BAS002', name: 'نظارة شمسية بولارايزد اقتصادية', type: 'SUNGLASSES', cat: 'SOL', purchase: 12000, selling: 29900, reorder: 4 },
    { sku: 'LN-ES-SINGLE', name: 'عدسة أحادية البؤرة Essilor', type: 'LENS', cat: 'VER', brand: 'Essilor', purchase: 15000, selling: 35000, reorder: 10 },
    { sku: 'LN-ES-PROG', name: 'عدسة تصحيح تدريجي Essilor Varilux', type: 'LENS', cat: 'VER', brand: 'Essilor', purchase: 42000, selling: 95000, reorder: 6 },
    { sku: 'LN-ZS-BLUE', name: 'عدسة Zeiss بتغطية الضوء الأزرق', type: 'LENS', cat: 'VER', brand: 'Zeiss', purchase: 38000, selling: 85000, reorder: 5 },
    { sku: 'LN-HO-PHOTO', name: 'عدسة Hoya متلونة ضوئياً', type: 'LENS', cat: 'VER', brand: 'Hoya', purchase: 44000, selling: 99000, reorder: 4 },
    { sku: 'CL-BIO-MON', name: 'عدسة لاصقة Biofinity شهرية', type: 'CONTACT_LENS', cat: 'LEN', brand: 'Biofinity', purchase: 9000, selling: 24900, reorder: 8 },
    { sku: 'CL-ACU-DAY', name: 'عدسة لاصقة Acuvue يومية (30 عدسة)', type: 'CONTACT_LENS', cat: 'LEN', brand: 'Acuvue', purchase: 12000, selling: 29900, reorder: 8 },
    { sku: 'AC-CASE', name: 'علبة نظارات جلدية', type: 'ACCESSORY', cat: 'ACC', purchase: 2000, selling: 6900, reorder: 10 },
    { sku: 'AC-CHAIN', name: 'سلسلة نظارات', type: 'ACCESSORY', cat: 'ACC', purchase: 1000, selling: 3900, reorder: 10 },
    { sku: 'AC-CLOTH', name: 'قماش تنظيف مايكروفايبر', type: 'ACCESSORY', cat: 'ACC', purchase: 300, selling: 1500, reorder: 20 },
    { sku: 'SRV-FITTING', name: 'أجرة تركيب وتعديل', type: 'SERVICE', cat: 'SRV', purchase: 0, selling: 5000, track: false },
    { sku: 'SRV-REPAIR', name: 'إصلاح إطار', type: 'SERVICE', cat: 'SRV', purchase: 0, selling: 10000, track: false },
  ]

  for (const p of products) {
    await db.product.create({
      data: {
        tenantId: tenant.id,
        categoryId: catByCode[p.cat],
        brandId: p.brand ? brandByName[p.brand] : null,
        sku: p.sku,
        name: p.name,
        productType: p.type,
        purchasePrice: p.purchase,
        sellingPrice: p.selling,
        reorderLevel: p.reorder ?? null,
        trackStock: p.track ?? true,
        ...(p.barcode ? { barcode: p.barcode } : {}),
      },
    })
  }

  // ===== عملاء عينة =====
  const customers = [
    { fullName: 'سميرة بنعلي', phone: '0661234567', address: 'حي المعاريف، الدار البيضاء' },
    { fullName: 'يوسف الإدريسي', phone: '0678901234', address: 'شارع الزرقطوني، الدار البيضاء' },
    { fullName: 'فاطمة الزهراء المرابط', phone: '0655112233' },
  ]
  for (const c of customers) {
    await db.customer.create({ data: { tenantId: tenant.id, ...c } })
  }

  // ===== مخزون افتتاحي واقعي (حركات PURCHASE_RECEIPT) =====
  const initialStock: Record<string, number> = {
    'FR-RB5154': 3, 'FR-RB6428': 2, 'FR-POL8053': 1, 'FR-BAS001': 8,
    'SG-RB4264': 2, 'SG-BAS002': 6,
    'LN-ES-SINGLE': 24, 'LN-ES-PROG': 10, 'LN-ZS-BLUE': 8, 'LN-HO-PHOTO': 5,
    'CL-BIO-MON': 15, 'CL-ACU-DAY': 12,
    'AC-CASE': 20, 'AC-CHAIN': 15, 'AC-CLOTH': 50,
  }
  for (const [sku, qty] of Object.entries(initialStock)) {
    const product = await db.product.findFirst({ where: { tenantId: tenant.id, sku } })
    if (!product) continue
    await db.stockMovement.create({
      data: {
        tenantId: tenant.id,
        productId: product.id,
        movementType: 'PURCHASE_RECEIPT',
        quantity: qty,
        unitCost: product.purchasePrice,
        referenceType: 'OPENING_STOCK',
        reason: 'مخزون افتتاحي عند تفعيل النظام',
        occurredDay: new Date().toISOString().slice(0, 10),
      },
    })
  }
}
