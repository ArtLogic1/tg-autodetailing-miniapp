import { useState, useEffect, useMemo } from 'react';
import {
  Car,
  Calendar,
  Clock,
  CheckCircle2,
  Sparkles,
  Trash2,
  LayoutDashboard,
  Phone,
  ShieldCheck,
  MapPin,
  Plus,
  Settings,
  Lock,
  AlertCircle,
  Archive,
  CalendarOff,
  Layers
} from 'lucide-react';

const config = {
  brand: 'APEX DETAILING & WASH',
  subtitle: 'Премиальная автомойка и детейлинг-центр',
  address: import.meta.env.VITE_BUSINESS_ADDRESS || 'Адрес не указан',
  mapUrl: import.meta.env.VITE_BUSINESS_MAP_URL || '',
  phoneCall: import.meta.env.VITE_BUSINESS_PHONE || '',
  specialistLabel: 'Выберите бокс заезда',
  specialists: [
    {
      id: 'b1',
      title: 'Бокс №1: Автомойка и Уход',
      exp: 'Трехфазная мойка • Кварц • Турбосушка',
      badge: 'БОКС 1'
    },
    {
      id: 'b2',
      title: 'Бокс №2: Автомойка и Химчистка',
      exp: 'Комплексная мойка • Глубокая чистка • Озонация',
      badge: 'БОКС 2'
    },
    {
      id: 'b3',
      title: 'Детейлинг-бокс: Полировка и Керамика',
      exp: 'Чистая зона • Керамика 9H • Химчистка с разбором',
      badge: 'PRO VIP'
    }
  ]
};

const BODY_TYPES = [
  { id: 'sedan', label: 'Седан', short: 'Седан', multiplier: 1.0, hint: 'Базовый тариф' },
  { id: 'crossover', label: 'Кроссовер', short: 'Кроссовер', multiplier: 1.2, hint: '+20% к прайсу' },
  {
    id: 'suv',
    label: 'Внедорожник / Джип',
    short: 'Внедорожник',
    multiplier: 1.4,
    hint: '+40% к прайсу'
  }
];

const TIME_SLOTS = ['10:00', '11:30', '13:00', '15:00', '16:30', '18:00', '19:30', '21:00'];

function calcPrice(basePrice, multiplier) {
  if (multiplier === 1) return basePrice;
  return Math.round((basePrice * multiplier) / 500) * 500;
}

function parseDurationMinutes(durationStr) {
  if (!durationStr) return 60;
  const minMatch = durationStr.match(/(\d+)\s*мин/i);
  if (minMatch) return Number(minMatch[1]);
  const hourMatch = durationStr.match(/(\d+)\s*ч/i);
  if (hourMatch) return Number(hourMatch[1]) * 60;
  return 60;
}

function timeToMinutes(tStr) {
  const [hh, mm] = (tStr || '00:00').split(':').map(Number);
  return hh * 60 + mm;
}

function generateWeekDates() {
  const daysShort = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  const monthsShort = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const list = [];
  const now = new Date();
  for (let i = 0; i < 7; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const iso = `${yyyy}-${mm}-${dd}`;
    const dayNum = d.getDate();
    const monthName = monthsShort[d.getMonth()];
    const prefix = i === 0 ? 'Сегодня' : i === 1 ? 'Завтра' : daysShort[d.getDay()];
    list.push({
      iso,
      shortTitle: prefix,
      subTitle: `${dayNum} ${monthName}`,
      fullLabel: `${prefix}, ${dayNum} ${monthName}`
    });
  }
  return list;
}

function formatKzPhone(raw, prev = '') {
  const isDeleting = raw.length < prev.length;
  let digits = raw.replace(/\D/g, '');
  const prevDigits = prev.replace(/\D/g, '');

  if (isDeleting && digits.length === prevDigits.length && digits.length > 0) {
    digits = digits.slice(0, -1);
  }

  if (!digits || (isDeleting && digits === '7')) return '';

  if (digits[0] === '8') digits = '7' + digits.slice(1);
  if (digits[0] !== '7') digits = '7' + digits;
  digits = digits.slice(0, 11);

  let res = '+7';
  if (digits.length > 1) res += ' (' + digits.slice(1, 4);
  if (digits.length > 4) res += ') ' + digits.slice(4, 7);
  if (digits.length > 7) res += '-' + digits.slice(7, 9);
  if (digits.length > 9) res += '-' + digits.slice(9, 11);
  return res;
}

function getPhoneDigits(phoneStr) {
  const d = (phoneStr || '').replace(/\D/g, '');
  if (d.length === 11 && (d[0] === '7' || d[0] === '8')) {
    return '7' + d.slice(1);
  }
  return '';
}

function isSlotPastClient(dateIso, timeStr) {
  const now = new Date();
  const [hh, mm] = timeStr.split(':').map(Number);
  const [y, m, d] = dateIso.split('-').map(Number);
  const slotDate = new Date(y, m - 1, d, hh, mm);
  return slotDate < now;
}

export default function App() {
  const nicheKey = 'detailing';
  const weekDates = useMemo(() => generateWeekDates(), []);

  const [isAdminUser, setIsAdminUser] = useState(false);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [role, setRole] = useState('client');
  const [activeTab, setActiveTab] = useState('book');
  const [adminTab, setAdminTab] = useState('bookings');
  const [showArchived, setShowArchived] = useState(false);

  const [services, setServices] = useState([]);
  const [selectedSpec, setSelectedSpec] = useState(config.specialists[0].id);
  const [bodyType, setBodyType] = useState(BODY_TYPES[0].id);
  const [selectedServices, setSelectedServices] = useState([]);
  const [selectedDateIso, setSelectedDateIso] = useState(weekDates[0].iso);
  const [selectedTime, setSelectedTime] = useState('15:00');
  const [phone, setPhone] = useState(() => localStorage.getItem('tma_client_phone') || '');
  const [carInfo, setCarInfo] = useState('');
  const [showSuccess, setShowSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [bookings, setBookings] = useState([]);
  const [blockedSlots, setBlockedSlots] = useState([]);

  const [newSrvName, setNewSrvName] = useState('');
  const [newSrvPrice, setNewSrvPrice] = useState('');
  const [newSrvDuration, setNewSrvDuration] = useState('');

  const getHeaders = () => {
    const initData = window.Telegram?.WebApp?.initData || '';
    return {
      'Content-Type': 'application/json',
      'X-Telegram-Init-Data': initData,
      'X-Client-Phone': phone
    };
  };

  const loadData = async () => {
    try {
      const headers = getHeaders();
      const [meRes, bRes, sRes, blkRes] = await Promise.all([
        fetch('/api/me', { headers }),
        fetch('/api/bookings', { headers }),
        fetch('/api/services', { headers }),
        fetch('/api/blocked_slots', { headers })
      ]);
      if (meRes.ok) {
        const meData = await meRes.json();
        setIsAdminUser(Boolean(meData.isAdmin));
        setCurrentUserId(meData.userId);
      }
      if (bRes.ok) {
        setBookings(await bRes.json());
      }
      if (sRes.ok) {
        const sData = await sRes.json();
        setServices(sData);
        const currentNicheSrvs = sData.filter((s) => s.niche === nicheKey);
        if (currentNicheSrvs.length > 0 && selectedServices.length === 0) {
          setSelectedServices([currentNicheSrvs[0].id]);
        }
      }
      if (blkRes.ok) {
        setBlockedSlots(await blkRes.json());
      }
    } catch {
      console.error('Ошибка синхронизации');
    }
  };

  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    if (tg) {
      tg.ready();
      tg.expand();
    }
    loadData();
  }, []);

  const triggerHaptic = () => {
    const tg = window.Telegram?.WebApp;
    if (tg?.isVersionAtLeast?.('6.1')) {
      tg.HapticFeedback?.impactOccurred('light');
    }
  };

  const nicheServices = services.filter((s) => s.niche === nicheKey);
  const nicheBookings = bookings.filter((b) => b.niche === nicheKey);
  const currentSpecObj = config.specialists.find((s) => s.id === selectedSpec);
  const currentBody = BODY_TYPES.find((b) => b.id === bodyType) || BODY_TYPES[0];
  const selectedDateObj = weekDates.find((d) => d.iso === selectedDateIso) || weekDates[0];

  const getServicePrice = (basePrice) => calcPrice(basePrice, currentBody.multiplier);

  const selectedDurationMin = useMemo(() => {
    const chosen = nicheServices.filter((s) => selectedServices.includes(s.id));
    if (chosen.length === 0) return 60;
    return chosen.reduce((sum, s) => sum + parseDurationMinutes(s.duration), 0);
  }, [nicheServices, selectedServices]);

  const occupiedRangesForDay = useMemo(() => {
    const ranges = [];
    nicheBookings
      .filter((b) => b.specialist === currentSpecObj?.title && b.dateIso === selectedDateIso)
      .forEach((b) => {
        const startM = timeToMinutes(b.time);
        let durM = 90;
        if (Array.isArray(b.services) && b.services.length > 0) {
          durM = b.services.reduce((acc, sName) => {
            const cleanName = sName.replace(/\s*\[.*\]$/, '');
            const found = nicheServices.find((srv) => srv.name === cleanName);
            return acc + (found ? parseDurationMinutes(found.duration) : 60);
          }, 0);
        }
        ranges.push([startM, startM + Math.max(60, durM)]);
      });
    return ranges;
  }, [nicheBookings, currentSpecObj, selectedDateIso, nicheServices]);

  const adminBlockedTimesForSlot = blockedSlots
    .filter(
      (bs) =>
        bs.niche === nicheKey &&
        bs.specialist === currentSpecObj?.title &&
        bs.date_iso === selectedDateIso
    )
    .map((bs) => bs.time);

  const bookedTimesForSlot = TIME_SLOTS.filter((t) => {
    const m = timeToMinutes(t);
    return occupiedRangesForDay.some(([s, e]) => m >= s && m < e);
  });

  const unavailableSlots = TIME_SLOTS.filter((t) => {
    if (isSlotPastClient(selectedDateIso, t)) return true;
    if (adminBlockedTimesForSlot.includes(t)) return true;
    const reqStart = timeToMinutes(t);
    const reqEnd = reqStart + Math.max(60, selectedDurationMin);
    if (reqEnd > 22 * 60 + 30) return true;
    const overlapsBooking = occupiedRangesForDay.some(
      ([bStart, bEnd]) => reqStart < bEnd && bStart < reqEnd
    );
    if (overlapsBooking) return true;
    const overlapsAdminBlock = adminBlockedTimesForSlot.some((bt) => {
      const bm = timeToMinutes(bt);
      return reqStart <= bm && bm < reqEnd;
    });
    return overlapsAdminBlock;
  });

  useEffect(() => {
    if (unavailableSlots.includes(selectedTime)) {
      const firstFree = TIME_SLOTS.find((t) => !unavailableSlots.includes(t));
      if (firstFree) setSelectedTime(firstFree);
    }
  }, [selectedSpec, selectedDateIso, selectedServices, bookings, blockedSlots]);

  const toggleService = (id) => {
    triggerHaptic();
    const srvObj = nicheServices.find((s) => s.id === id);
    if (srvObj && parseDurationMinutes(srvObj.duration) >= 240 && selectedSpec === 'b1') {
      setSelectedSpec('b3');
    }
    if (selectedServices.includes(id)) {
      if (selectedServices.length > 1) {
        setSelectedServices(selectedServices.filter((item) => item !== id));
      }
    } else {
      setSelectedServices([...selectedServices, id]);
    }
  };

  const totalPrice = nicheServices
    .filter((s) => selectedServices.includes(s.id))
    .reduce((sum, s) => sum + getServicePrice(s.price), 0);

  const isPhoneValid = getPhoneDigits(phone).length === 11;
  const isCurrentSlotFree = !unavailableSlots.includes(selectedTime);

  const myClientBookings = nicheBookings.filter((b) => {
    if (b.isArchived) return false;
    if (currentUserId && b.userId === currentUserId) return true;
    const myDigits = getPhoneDigits(phone);
    return myDigits && getPhoneDigits(b.phone) === myDigits;
  });

  const handleCreateBooking = async () => {
    setErrorMsg('');
    if (!isPhoneValid) {
      setErrorMsg('Введите полный номер телефона (+7 7XX XXX-XX-XX)');
      return;
    }
    if (!isCurrentSlotFree) {
      setErrorMsg('Для выбранной услуги недостаточно времени в этом слоте. Выберите время раньше.');
      return;
    }

    triggerHaptic();
    localStorage.setItem('tma_client_phone', phone);

    const cleanCar = carInfo.trim().slice(0, 40);
    const orderTag = cleanCar ? `${currentBody.short}, ${cleanCar}` : currentBody.short;

    const chosenServiceNames = nicheServices
      .filter((s) => selectedServices.includes(s.id))
      .map((s, index) => (index === 0 ? `${s.name} [${orderTag}]` : s.name));

    const tgUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
    const clientName = tgUser
      ? `${tgUser.first_name} ${tgUser.last_name || ''}`.trim()
      : 'Клиент';

    const payload = {
      niche: nicheKey,
      clientName,
      phone,
      specialist: currentSpecObj?.title || '',
      services: chosenServiceNames,
      dateIso: selectedDateObj.iso,
      date: selectedDateObj.fullLabel,
      time: selectedTime,
      total: totalPrice,
      userId: tgUser?.id || currentUserId || null
    };

    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setErrorMsg(errData.detail || 'Не удалось создать запись');
        return;
      }
      await loadData();
      setShowSuccess(true);
      setTimeout(() => {
        setShowSuccess(false);
        setActiveTab('my_bookings');
      }, 1400);
    } catch {
      setErrorMsg('Ошибка соединения с сервером');
    }
  };

  const handleDeleteBooking = async (id) => {
    triggerHaptic();
    try {
      const res = await fetch(`/api/bookings/${id}`, {
        method: 'DELETE',
        headers: getHeaders()
      });
      if (res.ok) {
        setBookings(bookings.filter((b) => b.id !== id));
      }
    } catch {
      console.error('Ошибка удаления');
    }
  };

  const handleToggleSlots = async (slotsArray) => {
    triggerHaptic();
    await fetch('/api/blocked_slots/toggle', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        niche: nicheKey,
        specialist: currentSpecObj?.title || '',
        dateIso: selectedDateIso,
        slots: slotsArray
      })
    });
    await loadData();
  };

  const handleAddService = async (e) => {
    e.preventDefault();
    if (!newSrvName || !newSrvPrice) return;
    triggerHaptic();
    await fetch('/api/services', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        niche: nicheKey,
        name: newSrvName,
        price: Number(newSrvPrice),
        duration: newSrvDuration.trim() || '60 мин'
      })
    });
    setNewSrvName('');
    setNewSrvPrice('');
    setNewSrvDuration('');
    await loadData();
  };

  const handleUpdatePrice = async (id, currentPrice) => {
    const nextPrice = prompt('Введите новую базовую стоимость для седана (₸):', currentPrice);
    if (!nextPrice || isNaN(Number(nextPrice))) return;
    await fetch(`/api/services/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({ price: Number(nextPrice) })
    });
    await loadData();
  };

  const handleDeleteService = async (id) => {
    triggerHaptic();
    await fetch(`/api/services/${id}`, {
      method: 'DELETE',
      headers: getHeaders()
    });
    await loadData();
  };

  const activeBookingsList = nicheBookings.filter((b) => !b.isArchived);
  const archivedBookingsList = nicheBookings.filter((b) => b.isArchived);
  const displayedAdminBookings = showArchived ? archivedBookingsList : activeBookingsList;
  const totalRevenue = activeBookingsList.reduce((sum, b) => sum + b.total, 0);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 pb-28 max-w-md mx-auto border-x border-zinc-900 shadow-2xl">
      {isAdminUser && (
        <div className="bg-zinc-900/90 border-b border-zinc-800 px-4 py-2 sticky top-0 z-30 backdrop-blur-md">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-400 font-medium flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
              Режим просмотра:
            </span>
            <div className="flex bg-zinc-950 p-1 rounded-lg border border-zinc-800">
              <button
                onClick={() => setRole('client')}
                className={`px-3 py-1 rounded-md font-medium transition ${
                  role === 'client' ? 'bg-sky-500 text-black' : 'text-zinc-400'
                }`}
              >
                Клиент
              </button>
              <button
                onClick={() => setRole('admin')}
                className={`flex items-center gap-1 px-3 py-1 rounded-md font-medium transition ${
                  role === 'admin' ? 'bg-emerald-500 text-black' : 'text-zinc-400'
                }`}
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                Админ
              </button>
            </div>
          </div>
        </div>
      )}

      <header className="px-5 pt-6 pb-4 bg-linear-to-b from-zinc-900 to-zinc-950 border-b border-zinc-900">
        <div className="flex items-center justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-400 bg-sky-500/10 px-2.5 py-1 rounded-full border border-sky-500/20">
              <Sparkles className="w-3 h-3" /> Онлайн-запись 24/7
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight mt-2 text-white">
              {config.brand}
            </h1>
            <p className="text-sm text-zinc-400">{config.subtitle}</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
            <Car className="w-6 h-6" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-zinc-800/80 text-xs text-zinc-400">
          <span className="flex items-center gap-1.5 truncate">
            <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            {config.address}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {config.mapUrl && <a
              href={config.mapUrl}
              target="_blank"
              rel="noreferrer"
              className="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-200 hover:bg-zinc-700 font-medium"
            >
              2ГИС
            </a>}
            {config.phoneCall && <a
              href={`tel:${config.phoneCall}`}
              className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-400 border border-sky-500/30 font-medium"
            >
              Позвонить
            </a>}
          </div>
        </div>

        {role === 'client' || !isAdminUser ? (
          <div className="grid grid-cols-2 gap-2 mt-4 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
            <button
              onClick={() => setActiveTab('book')}
              className={`py-2 text-sm font-semibold rounded-lg transition ${
                activeTab === 'book' ? 'bg-sky-500 text-black shadow' : 'text-zinc-400'
              }`}
            >
              Новая запись
            </button>
            <button
              onClick={() => setActiveTab('my_bookings')}
              className={`py-2 text-sm font-semibold rounded-lg transition flex items-center justify-center gap-1.5 ${
                activeTab === 'my_bookings' ? 'bg-sky-500 text-black shadow' : 'text-zinc-400'
              }`}
            >
              Мои записи
              <span className="px-1.5 py-0.5 text-xs rounded-full bg-black/20">
                {myClientBookings.length}
              </span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1.5 mt-4 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
            <button
              onClick={() => setAdminTab('bookings')}
              className={`py-2 text-xs font-semibold rounded-lg transition ${
                adminTab === 'bookings' ? 'bg-emerald-500 text-black shadow' : 'text-zinc-400'
              }`}
            >
              Брони ({activeBookingsList.length})
            </button>
            <button
              onClick={() => setAdminTab('schedule')}
              className={`py-2 text-xs font-semibold rounded-lg transition flex items-center justify-center gap-1 ${
                adminTab === 'schedule' ? 'bg-emerald-500 text-black shadow' : 'text-zinc-400'
              }`}
            >
              <CalendarOff className="w-3.5 h-3.5" /> График
            </button>
            <button
              onClick={() => setAdminTab('services')}
              className={`py-2 text-xs font-semibold rounded-lg transition flex items-center justify-center gap-1 ${
                adminTab === 'services' ? 'bg-emerald-500 text-black shadow' : 'text-zinc-400'
              }`}
            >
              <Settings className="w-3.5 h-3.5" /> Прайс
            </button>
          </div>
        )}
      </header>

      {role === 'admin' && isAdminUser ? (
        <main className="p-5 space-y-5">
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider text-emerald-400 font-semibold">
                Панель владельца • {config.brand}
              </span>
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="grid grid-cols-2 gap-4 mt-4">
              <div className="bg-zinc-900/80 p-3 rounded-xl border border-zinc-800">
                <p className="text-xs text-zinc-400">Активных броней</p>
                <p className="text-2xl font-bold text-white mt-1">{activeBookingsList.length}</p>
              </div>
              <div className="bg-zinc-900/80 p-3 rounded-xl border border-zinc-800">
                <p className="text-xs text-zinc-400">Ожидаемая выручка</p>
                <p className="text-2xl font-bold text-emerald-400 mt-1 whitespace-nowrap">
                  {totalRevenue.toLocaleString()} ₸
                </p>
              </div>
            </div>
          </div>

          {adminTab === 'bookings' && (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                  {showArchived ? 'Архив прошедших записей' : 'Актуальные записи'}
                </h2>
                <button
                  onClick={() => setShowArchived(!showArchived)}
                  className="text-xs flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300"
                >
                  <Archive className="w-3.5 h-3.5 text-emerald-400" />
                  {showArchived
                    ? `К активным (${activeBookingsList.length})`
                    : `Архив (${archivedBookingsList.length})`}
                </button>
              </div>

              {displayedAdminBookings.length === 0 ? (
                <div className="text-center py-10 bg-zinc-900/40 rounded-2xl border border-zinc-800 text-zinc-500 text-sm">
                  {showArchived ? 'В архиве пока пусто' : 'Активных записей пока нет'}
                </div>
              ) : (
                <div className="space-y-3">
                  {displayedAdminBookings.map((b) => (
                    <div
                      key={b.id}
                      className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <span
                            className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                              b.isArchived
                                ? 'bg-zinc-800 text-zinc-400'
                                : 'bg-emerald-500/20 text-emerald-400'
                            }`}
                          >
                            {b.date} • {b.time} ({b.status})
                          </span>
                          <h3 className="font-bold text-white mt-1.5">{b.clientName}</h3>
                          <a
                            href={`tel:${b.phone}`}
                            className="text-xs text-sky-400 hover:underline"
                          >
                            {b.phone}
                          </a>
                        </div>
                        <button
                          onClick={() => handleDeleteBooking(b.id)}
                          className="p-2 text-zinc-500 hover:text-red-400 transition"
                          title="Удалить и освободить слот"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="text-xs text-zinc-300 border-t border-zinc-800 pt-2.5 space-y-1">
                        <p className="text-zinc-400">
                          Бокс:{' '}
                          <span className="text-white font-medium">{b.specialist}</span>
                        </p>
                        <p className="text-zinc-400">
                          Услуги:{' '}
                          <span className="text-white font-medium">{b.services.join(', ')}</span>
                        </p>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
                        <span className="text-xs text-zinc-400">Сумма:</span>
                        <span className="font-bold text-sky-400 whitespace-nowrap">
                          {b.total.toLocaleString()} ₸
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {adminTab === 'schedule' && (
            <div className="space-y-4">
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  Управление рабочими часами и выходными
                </h3>
                <p className="text-xs text-zinc-400">
                  Нажмите на любой час, чтобы закрыть или открыть бокс для записи.
                </p>

                <div className="space-y-1.5 pt-1">
                  <label className="text-xs text-zinc-400">Бокс:</label>
                  <select
                    value={selectedSpec}
                    onChange={(e) => setSelectedSpec(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white"
                  >
                    {config.specialists.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5 pt-2">
                  <div className="grid grid-cols-4 gap-1.5">
                    {weekDates.slice(0, 4).map((d) => (
                      <button
                        key={d.iso}
                        onClick={() => setSelectedDateIso(d.iso)}
                        className={`py-2 px-1 rounded-xl text-center border transition ${
                          selectedDateIso === d.iso
                            ? 'bg-emerald-500 text-black border-emerald-500 font-bold'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                        }`}
                      >
                        <div className="text-[11px]">{d.shortTitle}</div>
                        <div className="text-[10px] opacity-80">{d.subTitle}</div>
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {weekDates.slice(4, 7).map((d) => (
                      <button
                        key={d.iso}
                        onClick={() => setSelectedDateIso(d.iso)}
                        className={`py-1.5 px-1 rounded-xl text-center border transition ${
                          selectedDateIso === d.iso
                            ? 'bg-emerald-500 text-black border-emerald-500 font-bold'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                        }`}
                      >
                        <span className="text-[11px]">
                          {d.shortTitle}, {d.subTitle}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 pt-3">
                  {TIME_SLOTS.map((t) => {
                    const isBlocked = adminBlockedTimesForSlot.includes(t);
                    const isBooked = bookedTimesForSlot.includes(t);
                    return (
                      <button
                        key={t}
                        onClick={() => handleToggleSlots([t])}
                        className={`py-2.5 rounded-xl text-xs font-semibold border transition flex items-center justify-center gap-1 ${
                          isBlocked
                            ? 'bg-red-500/20 border-red-500/50 text-red-300 line-through'
                            : isBooked
                            ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
                            : 'bg-zinc-950 border-zinc-800 text-emerald-400'
                        }`}
                      >
                        {isBlocked ? <Lock className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                        {t}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2">
                  <button
                    onClick={() =>
                      handleToggleSlots(
                        TIME_SLOTS.filter((t) => !adminBlockedTimesForSlot.includes(t))
                      )
                    }
                    className="py-2 rounded-xl text-xs font-semibold bg-red-500/15 text-red-300 border border-red-500/30"
                  >
                    Закрыть бокс на день
                  </button>
                  <button
                    onClick={() => handleToggleSlots(adminBlockedTimesForSlot)}
                    className="py-2 rounded-xl text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                  >
                    Открыть все часы
                  </button>
                </div>
              </div>
            </div>
          )}

          {adminTab === 'services' && (
            <div className="space-y-4">
              <form
                onSubmit={handleAddService}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3"
              >
                <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                  <Plus className="w-4 h-4" /> Добавить новую услугу
                </h3>
                <input
                  type="text"
                  placeholder="Название услуги"
                  value={newSrvName}
                  onChange={(e) => setNewSrvName(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    placeholder="Цена, седан (₸)"
                    value={newSrvPrice}
                    onChange={(e) => setNewSrvPrice(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-white"
                  />
                  <input
                    type="text"
                    placeholder="Время (напр. 60 мин)"
                    value={newSrvDuration}
                    onChange={(e) => setNewSrvDuration(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full bg-emerald-500 text-black font-bold py-2.5 rounded-xl text-sm"
                >
                  Сохранить в прайс
                </button>
              </form>

              <div className="space-y-2">
                {nicheServices.map((srv) => (
                  <div
                    key={srv.id}
                    className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-white">{srv.name}</p>
                      <p className="text-xs text-zinc-400">{srv.duration}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleUpdatePrice(srv.id, srv.price)}
                        className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-400 border border-sky-500/30 text-xs font-bold whitespace-nowrap"
                      >
                        {srv.price.toLocaleString()} ₸ ✎
                      </button>
                      <button
                        onClick={() => handleDeleteService(srv.id)}
                        className="p-1.5 text-zinc-500 hover:text-red-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      ) : activeTab === 'my_bookings' ? (
        <main className="p-5 space-y-4">
          {myClientBookings.length === 0 ? (
            <div className="text-center py-12 bg-zinc-900/40 rounded-2xl border border-zinc-800 space-y-3">
              <Calendar className="w-10 h-10 text-zinc-600 mx-auto" />
              <p className="text-zinc-400 text-sm">У вас пока нет активных записей</p>
              <button
                onClick={() => setActiveTab('book')}
                className="px-4 py-2 bg-sky-500 text-black font-semibold text-sm rounded-xl"
              >
                Записаться сейчас
              </button>
            </div>
          ) : (
            myClientBookings.map((b) => (
              <div
                key={b.id}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-400 border border-sky-500/30">
                    {b.date} в {b.time}
                  </span>
                  <button
                    onClick={() => handleDeleteBooking(b.id)}
                    className="text-xs text-red-400 hover:underline flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Отменить
                  </button>
                </div>
                <div>
                  <h3 className="font-bold text-white">{b.specialist}</h3>
                  <p className="text-xs text-zinc-400 mt-1">{b.services.join(' + ')}</p>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-zinc-800 text-sm">
                  <span className="text-zinc-400">Стоимость:</span>
                  <span className="font-bold text-sky-400 whitespace-nowrap">
                    {b.total.toLocaleString()} ₸
                  </span>
                </div>
              </div>
            ))
          )}
        </main>
      ) : (
        <main className="p-5 space-y-6">
          {errorMsg && (
            <div className="bg-red-500/15 border border-red-500/40 text-red-300 px-4 py-3 rounded-2xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <section className="space-y-2.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-sky-400" /> 1. {config.specialistLabel}
            </label>
            <div className="space-y-2">
              {config.specialists.map((spec) => {
                const active = selectedSpec === spec.id;
                return (
                  <button
                    key={spec.id}
                    onClick={() => {
                      triggerHaptic();
                      setSelectedSpec(spec.id);
                    }}
                    className={`w-full text-left p-3.5 rounded-2xl border transition flex items-center justify-between gap-3 ${
                      active
                        ? 'bg-sky-500/10 border-sky-500 text-white'
                        : 'bg-zinc-900/70 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-sm">{spec.title}</p>
                      <p className="text-xs text-zinc-400 mt-0.5">{spec.exp}</p>
                    </div>
                    <span className="shrink-0 text-[10px] font-bold tracking-wider bg-zinc-800 px-2.5 py-1 rounded-lg text-sky-400">
                      {spec.badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-2.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Car className="w-3.5 h-3.5 text-sky-400" /> 2. Тип кузова автомобиля
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {BODY_TYPES.map((bt) => {
                const active = bodyType === bt.id;
                return (
                  <button
                    key={bt.id}
                    onClick={() => {
                      triggerHaptic();
                      setBodyType(bt.id);
                    }}
                    className={`py-2 px-1 rounded-xl text-center border transition flex flex-col items-center justify-center ${
                      active
                        ? 'bg-sky-500 text-black border-sky-500 font-bold'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    <span className="text-xs leading-tight">{bt.label}</span>
                    <span className="text-[10px] opacity-80 mt-0.5">{bt.hint}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-2.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-sky-400" /> 3. Выберите услуги
            </label>
            <div className="space-y-2">
              {nicheServices.map((srv) => {
                const checked = selectedServices.includes(srv.id);
                return (
                  <button
                    key={srv.id}
                    onClick={() => toggleService(srv.id)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition flex items-center justify-between gap-3 ${
                      checked
                        ? 'bg-sky-500/10 border-sky-500 text-white'
                        : 'bg-zinc-900/70 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm">{srv.name}</p>
                      {srv.duration && (
                        <p className="text-xs text-zinc-400 mt-0.5">Длительность: {srv.duration}</p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-sm text-sky-400 whitespace-nowrap">
                        {getServicePrice(srv.price).toLocaleString()} ₸
                      </p>
                      <span className="text-[11px] text-zinc-400 whitespace-nowrap block">
                        {checked ? 'Выбрано ✓' : 'Выбрать'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-sky-400" /> 4. Дата и время заезда
              </label>
              <span className="text-[11px] text-sky-400">
                Время работ: ~{Math.round((selectedDurationMin / 60) * 10) / 10} ч.
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {weekDates.slice(0, 4).map((d) => (
                <button
                  key={d.iso}
                  onClick={() => {
                    triggerHaptic();
                    setSelectedDateIso(d.iso);
                  }}
                  className={`py-2 px-1 rounded-xl text-center border transition ${
                    selectedDateIso === d.iso
                      ? 'bg-sky-500 text-black border-sky-500 font-bold'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                  }`}
                >
                  <div className="text-xs">{d.shortTitle}</div>
                  <div className="text-[10px] opacity-80">{d.subTitle}</div>
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {weekDates.slice(4, 7).map((d) => (
                <button
                  key={d.iso}
                  onClick={() => {
                    triggerHaptic();
                    setSelectedDateIso(d.iso);
                  }}
                  className={`py-1.5 px-1 rounded-xl text-center border transition ${
                    selectedDateIso === d.iso
                      ? 'bg-sky-500 text-black border-sky-500 font-bold'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                  }`}
                >
                  <span className="text-xs">{d.shortTitle}, {d.subTitle}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-4 gap-2 pt-1">
              {TIME_SLOTS.map((t) => {
                const isOccupied = unavailableSlots.includes(t);
                const isSelected = selectedTime === t && !isOccupied;
                return (
                  <button
                    key={t}
                    disabled={isOccupied}
                    onClick={() => {
                      triggerHaptic();
                      setSelectedTime(t);
                    }}
                    className={`py-2 rounded-xl text-xs font-semibold border transition flex items-center justify-center gap-1 ${
                      isOccupied
                        ? 'bg-zinc-950 border-zinc-900 text-zinc-600 line-through cursor-not-allowed'
                        : isSelected
                        ? 'bg-sky-500/20 border-sky-500 text-sky-400'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    {isOccupied ? <Lock className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                    {t}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-sky-400" /> 5. Ваш номер телефона *
              </label>
              {!isPhoneValid && (
                <span className="text-[11px] text-sky-400">Обязательное поле</span>
              )}
            </div>

            <div className="relative">
              <input
                type="tel"
                placeholder="+7 (7XX) XXX-XX-XX"
                value={phone}
                onChange={(e) => {
                  setErrorMsg('');
                  setPhone(formatKzPhone(e.target.value, phone));
                }}
                className={`w-full bg-zinc-900 border rounded-xl pl-4 pr-10 py-3 text-sm text-white focus:outline-none ${
                  isPhoneValid
                    ? 'border-emerald-500/60 focus:border-emerald-500'
                    : 'border-zinc-800 focus:border-sky-500'
                }`}
              />
              {phone && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setPhone('');
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 px-1.5 py-1 text-sm"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="pt-1 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-zinc-400">Марка или гос. номер авто</span>
                <span className="text-[10px] text-zinc-600">необязательно</span>
              </div>
              <div className="relative">
                <Car className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                <input
                  type="text"
                  maxLength={40}
                  placeholder="напр. Camry 70 / 777 AAA 06"
                  value={carInfo}
                  onChange={(e) => setCarInfo(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 focus:border-sky-500 rounded-xl pl-9 pr-3 py-2.5 text-xs text-white focus:outline-none"
                />
              </div>
            </div>
          </section>
        </main>
      )}

      {(role === 'client' || !isAdminUser) && activeTab === 'book' && (
        <div className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-zinc-900/95 backdrop-blur-md border-t border-zinc-800 p-4 z-20">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs text-zinc-400">
                {selectedDateObj.shortTitle} в {selectedTime} • {currentBody.short}
              </p>
              <p className="text-lg font-extrabold text-sky-400 whitespace-nowrap">
                {totalPrice.toLocaleString()} ₸
              </p>
            </div>
            <button
              onClick={handleCreateBooking}
              disabled={!isPhoneValid || !isCurrentSlotFree}
              className={`flex-1 font-extrabold py-3.5 px-6 rounded-xl transition ${
                isPhoneValid && isCurrentSlotFree
                  ? 'bg-sky-500 hover:bg-sky-400 active:scale-95 text-black shadow-lg shadow-sky-500/20'
                  : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
              }`}
            >
              {!isCurrentSlotFree
                ? 'Выберите время раньше'
                : isPhoneValid
                ? 'Подтвердить запись'
                : 'Введите номер'}
            </button>
          </div>
        </div>
      )}

      {showSuccess && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-6">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 text-center max-w-xs w-full space-y-3">
            <CheckCircle2 className="w-14 h-14 text-emerald-400 mx-auto animate-bounce" />
            <h3 className="text-lg font-bold text-white">Запись подтверждена!</h3>
            <p className="text-xs text-zinc-400">
              {selectedDateObj.fullLabel} в {selectedTime} • Детали отправлены вам в Telegram.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
