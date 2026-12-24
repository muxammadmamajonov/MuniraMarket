import type { Locale } from '../../locale';

export const AUDIT_ENTITY_TYPES = [
  'category',
  'product',
  'catalog',
  'user',
  'order',
  'staff_chat',
] as const;
export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];

export const AUDIT_ACTIONS = [
  'category.create',
  'category.update',
  'category.delete',
  'product.create',
  'product.update',
  'product.archive',
  'product.restore',
  'catalog.import',
  'user.role_change',
  'user.block',
  'user.unblock',
  'order.status_change',
  'order.item_adjust',
  'staff_chat.connect',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** Every field a change can name (`ALLOWED_FIELDS` of the API), plus the product descriptions. */
export type AuditField =
  | 'sku'
  | 'slug'
  | 'name_uz'
  | 'name_ru'
  | 'name_en'
  | 'description_uz'
  | 'description_ru'
  | 'category_id'
  | 'parent_id'
  | 'unit'
  | 'weight_step_g'
  | 'price_uzs'
  | 'old_price_uzs'
  | 'stock_quantity'
  | 'safety_stock'
  | 'sort_order'
  | 'is_active'
  | 'image_url'
  | 'archived'
  | 'out_of_stock_hold'
  | 'role'
  | 'is_blocked'
  | 'status'
  | 'quantity';

export interface AuditDict {
  title: string;
  entityFilter: string;
  actionFilter: string;
  allEntities: string;
  allActions: string;
  entityIdFilter: string;
  clearEntityId: string;
  loading: string;
  empty: string;
  emptyFiltered: string;
  table: string;
  columns: { when: string; actor: string; action: string; entity: string; details: string };
  entities: Record<AuditEntityType, string>;
  actions: Record<AuditAction, string>;
  fields: Record<AuditField, string>;
  system: string;
  noDetails: string;
  arrow: string;
  extra: {
    source: string;
    rows: string;
    creates: string;
    updates: string;
    unchanged: string;
    has_reason: string;
    order_number: string;
    sku: string;
    slug: string;
    marked_out_of_stock: string;
  };
}

export const auditDict: Record<Locale, AuditDict> = {
  uz: {
    title: 'Audit jurnali',
    entityFilter: 'Obyekt turi',
    actionFilter: 'Amal',
    allEntities: 'Barcha obyektlar',
    allActions: 'Barcha amallar',
    entityIdFilter: 'Obyekt: {id}',
    clearEntityId: 'Obyekt filtrini olib tashlash',
    loading: 'Jurnal yuklanmoqda…',
    empty: 'Jurnalda yozuvlar yo‘q.',
    emptyFiltered: 'Filtrga mos yozuv topilmadi.',
    table: 'Audit yozuvlari, yangilari birinchi',
    columns: {
      when: 'Vaqt',
      actor: 'Kim',
      action: 'Amal',
      entity: 'Obyekt',
      details: 'Tafsilotlar',
    },
    entities: {
      category: 'Kategoriya',
      product: 'Mahsulot',
      catalog: 'Katalog',
      user: 'Foydalanuvchi',
      order: 'Buyurtma',
      staff_chat: 'Xodimlar guruhi',
    },
    actions: {
      'category.create': 'Kategoriya yaratildi',
      'category.update': 'Kategoriya o‘zgartirildi',
      'category.delete': 'Kategoriya o‘chirildi',
      'product.create': 'Mahsulot yaratildi',
      'product.update': 'Mahsulot o‘zgartirildi',
      'product.archive': 'Mahsulot arxivlandi',
      'product.restore': 'Mahsulot tiklandi',
      'catalog.import': 'Katalog import qilindi',
      'user.role_change': 'Rol o‘zgartirildi',
      'user.block': 'Foydalanuvchi bloklandi',
      'user.unblock': 'Foydalanuvchi blokdan chiqarildi',
      'order.status_change': 'Buyurtma holati o‘zgardi',
      'order.item_adjust': 'Buyurtmada miqdor o‘zgardi',
      'staff_chat.connect': 'Xodimlar guruhi ulandi',
    },
    fields: {
      sku: 'Artikul',
      slug: 'Slug',
      name_uz: 'Nomi (o‘zbekcha)',
      name_ru: 'Nomi (ruscha)',
      name_en: 'Nomi (inglizcha)',
      description_uz: 'Tavsif (o‘zbekcha)',
      description_ru: 'Tavsif (ruscha)',
      category_id: 'Kategoriya',
      parent_id: 'Ota-kategoriya',
      unit: 'O‘lchov birligi',
      weight_step_g: 'Tarozi qadami (g)',
      price_uzs: 'Narxi',
      old_price_uzs: 'Eski narx',
      stock_quantity: 'Qoldiq',
      safety_stock: 'Do‘kon uchun zaxira',
      sort_order: 'Saralash tartibi',
      is_active: 'Do‘konda ko‘rinadi',
      image_url: 'Rasm',
      archived: 'Arxivda',
      out_of_stock_hold: 'Tugagan belgisi',
      role: 'Rol',
      is_blocked: 'Bloklangan',
      status: 'Holat',
      quantity: 'Miqdor',
    },
    system: 'Tizim',
    noDetails: '—',
    arrow: '→',
    extra: {
      source: 'manba',
      rows: 'qatorlar',
      creates: 'yangi',
      updates: 'yangilandi',
      unchanged: 'o‘zgarmadi',
      has_reason: 'sabab ko‘rsatilgan',
      order_number: 'buyurtma',
      sku: 'artikul',
      slug: 'slug',
      marked_out_of_stock: 'tugagan deb belgilangan',
    },
  },
  ru: {
    title: 'Журнал аудита',
    entityFilter: 'Тип объекта',
    actionFilter: 'Действие',
    allEntities: 'Все объекты',
    allActions: 'Все действия',
    entityIdFilter: 'Объект: {id}',
    clearEntityId: 'Снять фильтр по объекту',
    loading: 'Загрузка журнала…',
    empty: 'В журнале пока нет записей.',
    emptyFiltered: 'По фильтрам записей не найдено.',
    table: 'Записи аудита, сначала новые',
    columns: {
      when: 'Время',
      actor: 'Кто',
      action: 'Действие',
      entity: 'Объект',
      details: 'Подробности',
    },
    entities: {
      category: 'Категория',
      product: 'Товар',
      catalog: 'Каталог',
      user: 'Пользователь',
      order: 'Заказ',
      staff_chat: 'Группа сотрудников',
    },
    actions: {
      'category.create': 'Категория создана',
      'category.update': 'Категория изменена',
      'category.delete': 'Категория удалена',
      'product.create': 'Товар создан',
      'product.update': 'Товар изменён',
      'product.archive': 'Товар в архиве',
      'product.restore': 'Товар восстановлен',
      'catalog.import': 'Импорт каталога',
      'user.role_change': 'Роль изменена',
      'user.block': 'Пользователь заблокирован',
      'user.unblock': 'Пользователь разблокирован',
      'order.status_change': 'Статус заказа изменён',
      'order.item_adjust': 'Изменено количество в заказе',
      'staff_chat.connect': 'Группа сотрудников подключена',
    },
    fields: {
      sku: 'Артикул',
      slug: 'Slug',
      name_uz: 'Название (узбекский)',
      name_ru: 'Название (русский)',
      name_en: 'Название (английский)',
      description_uz: 'Описание (узбекский)',
      description_ru: 'Описание (русский)',
      category_id: 'Категория',
      parent_id: 'Родительская категория',
      unit: 'Единица измерения',
      weight_step_g: 'Шаг веса (г)',
      price_uzs: 'Цена',
      old_price_uzs: 'Старая цена',
      stock_quantity: 'Остаток',
      safety_stock: 'Резерв для магазина',
      sort_order: 'Порядок сортировки',
      is_active: 'Показывается в магазине',
      image_url: 'Изображение',
      archived: 'В архиве',
      out_of_stock_hold: 'Отметка «закончился»',
      role: 'Роль',
      is_blocked: 'Заблокирован',
      status: 'Статус',
      quantity: 'Количество',
    },
    system: 'Система',
    noDetails: '—',
    arrow: '→',
    extra: {
      source: 'источник',
      rows: 'строк',
      creates: 'новых',
      updates: 'обновлено',
      unchanged: 'без изменений',
      has_reason: 'причина указана',
      order_number: 'заказ',
      sku: 'артикул',
      slug: 'slug',
      marked_out_of_stock: 'отмечен закончившимся',
    },
  },
};
