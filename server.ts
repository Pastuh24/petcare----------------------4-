import express, { Request, Response, NextFunction } from "express";
import { createServer as createViteServer } from "vite";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";

dotenv.config();

const DB_FILE = path.resolve(process.cwd(), "petcare_store.json");

interface UserRecord {
  id: number;
  full_name: string;
  email: string;
  password_hash: string;
  timezone: string;
}

interface PetMemberRecord {
  id: number;
  pet_id: number;
  user_id: number;
  role: string;
  joined_at: string;
}

interface PetRecord {
  id: number;
  owner_id: number;
  name: string;
  species: string;
  breed: string;
  birth_date: string;
  sex: string;
  sterilized: boolean;
  microchip_number: string | null;
  notes: string | null;
  marks: string | null;
  photo_file_id: string | null;
  clinic_url: string | null;
  doctor_name: string | null;
  avatar_bg: string;
  avatar_accessory: string;
  share_code: string;
}

interface StoreData {
  nextId: number;
  users: UserRecord[];
  pets: PetRecord[];
  pet_members: PetMemberRecord[];
  health_records: any[];
  weights: any[];
  prescriptions: any[];
  meal_plans: any[];
  feeding_logs: any[];
  nutrition_logs: any[];
  reminders: any[];
  documents: any[];
  shopping_items: any[];
  activities: any[];
  match_profiles?: any[];
  match_decisions?: any[];
}

function generateShareCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const part = () =>
    Array.from({ length: 4 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
  return `PET-${part()}-${part()}-${part()}-${part()}`;
}

function hashPassword(pwd: string): string {
  return crypto.createHash("sha256").update(pwd + "_petcare_salt").digest("hex");
}

function loadStore(): StoreData {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, "utf-8");
      const parsed: StoreData = JSON.parse(raw);
      if (Array.isArray(parsed.users)) {
        for (const u of parsed.users) {
          if (u.full_name === "Илья (Демо 1)") u.full_name = "Илья";
          if (u.full_name === "Анна (Демо 2)") u.full_name = "Анна";
        }
      }
      if (!Array.isArray(parsed.match_profiles)) parsed.match_profiles = [];
      if (!Array.isArray(parsed.match_decisions)) parsed.match_decisions = [];
      return parsed;
    }
  } catch (e) {
    console.warn("Store read notice:", e);
  }
  return {
    nextId: 100,
    users: [],
    pets: [],
    pet_members: [],
    health_records: [],
    weights: [],
    prescriptions: [],
    meal_plans: [],
    feeding_logs: [],
    nutrition_logs: [],
    reminders: [],
    documents: [],
    shopping_items: [],
    activities: [],
    match_profiles: [],
    match_decisions: [],
  };
}

let store: StoreData = loadStore();

function saveStore() {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(store, null, 2), "utf-8");
  } catch (e) {
    console.warn("Store write notice:", e);
  }
}

function nextId(): number {
  store.nextId = (store.nextId || 100) + 1;
  return store.nextId;
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function seedDemoAccount(accountId: number): UserRecord {
  const isAcc2 = accountId === 2;
  const email = isAcc2 ? "demo2@petcare.app" : "demo1@petcare.app";
  const fullName = isAcc2 ? "Анна" : "Илья";
  const pwd = isAcc2 ? "demo_password_2" : "demo_password_1";

  let user = store.users.find((u) => u.email === email);
  if (!user) {
    user = {
      id: isAcc2 ? 2 : 1,
      full_name: fullName,
      email,
      password_hash: hashPassword(pwd),
      timezone: "Europe/Moscow",
    };
    store.users.push(user);
  } else if (user.full_name === "Илья (Демо 1)" || user.full_name === "Анна (Демо 2)") {
    user.full_name = fullName;
  }

  const userPets = store.pets.filter((p) => p.owner_id === user!.id);
  if (userPets.length >= 2) {
    saveStore();
    return user;
  }

  const today = todayStr();

  if (!isAcc2) {
    const barsikId = 1;
    if (!store.pets.some((p) => p.id === barsikId)) {
      store.pets.push({
        id: barsikId,
        owner_id: user.id,
        name: "Барсик",
        species: "Кот",
        breed: "Британская короткошёрстная",
        birth_date: "2023-08-16",
        sex: "Самец",
        sterilized: true,
        microchip_number: "643094100001234",
        notes: "Любит спать у окна на подушке и наблюдать за птицами",
        marks: "Аллергия на курицу (зуд ушей)",
        photo_file_id: null,
        clinic_url: "https://vet-friend.example.ru",
        doctor_name: "А. Соколова",
        avatar_bg: "lavender",
        avatar_accessory: "bow",
        share_code: "PET-BARS-8F92-K4M9",
      });

      store.health_records.push(
        {
          id: nextId(),
          pet_id: barsikId,
          record_type: "vaccination",
          event_date: "2026-08-12",
          title: "Комплексная прививка Мультифел-4",
          medicine_name: "Мультифел-4",
          clinic: "ВетКлиника Друг",
          doctor: "А. Соколова",
          result: "Перенёс отлично, температура в норме",
          comment: "Ежегодная ревакцинация от панлейкопении и ринотрахеита",
          next_date: "2027-08-12",
        },
        {
          id: nextId(),
          pet_id: barsikId,
          record_type: "parasite_treatment",
          event_date: "2026-09-12",
          title: "Обработка от паразитов",
          medicine_name: "Мильбемакс для кошек",
          comment: "Профилактика перед плановой вакцинацией",
          next_date: "2026-12-12",
        },
        {
          id: nextId(),
          pet_id: barsikId,
          record_type: "vet_visit",
          event_date: "2026-09-28",
          title: "Плановый осмотр и стоматолог",
          clinic: "ВетКлиника Друг",
          doctor: "А. Соколова",
          vet_conclusion: "Зубы чистые, десны здоровые, прикус правильный",
        }
      );

      store.weights.push(
        { id: nextId(), pet_id: barsikId, date: "2026-06-16", kg: 4.2 },
        { id: nextId(), pet_id: barsikId, date: "2026-07-16", kg: 4.4 },
        { id: nextId(), pet_id: barsikId, date: "2026-08-16", kg: 4.3 },
        { id: nextId(), pet_id: barsikId, date: "2026-09-16", kg: 4.5 },
        { id: nextId(), pet_id: barsikId, date: "2026-10-15", kg: 4.6 }
      );

      store.prescriptions.push({
        id: nextId(),
        pet_id: barsikId,
        name: "Витамины Beaphar Top 10",
        dose: "1 таблетка в день",
        start_date: "2026-10-01",
        duration: "30 дней",
        times: "09:00",
        status: "Активно",
      });

      const mp1Id = nextId();
      store.meal_plans.push(
        {
          id: mp1Id,
          pet_id: barsikId,
          food: "Индейка с тыквой (паштет), 60 г",
          time: "08:30",
          end_time: null,
          notes: "Комнатная температура, порция 60 г",
          completed_on: today,
        },
        {
          id: nextId(),
          pet_id: barsikId,
          food: "Сухой корм Grandorf White Fish, 40 г",
          time: "19:30",
          end_time: null,
          notes: "Свежая фильтрованная вода в поилке",
          completed_on: null,
        }
      );

      store.feeding_logs.push({
        id: nextId(),
        pet_id: barsikId,
        food: "Индейка с тыквой (паштет), 60 г",
        amount: "60 г",
        notes: "Съел всё с удовольствием",
        meal_plan_id: mp1Id,
        completion_day: today,
        actor: "Илья",
        at: new Date().toISOString(),
      });

      store.nutrition_logs.push(
        {
          id: nextId(),
          pet_id: barsikId,
          food_name: "Grandorf Белая рыба с рисом",
          brand: "Grandorf",
          kind: "food",
          date: "2026-10-10",
          liked: "yes",
          tolerated: "yes",
          adverse_reactions: null,
          price: 1450.0,
          notes: "Ест охотно, стул и шерсть в идеальном состоянии",
          created_at: new Date().toISOString(),
        },
        {
          id: nextId(),
          pet_id: barsikId,
          food_name: "Корм с курицей и печенью",
          brand: "Whiskas",
          kind: "food",
          date: "2026-09-30",
          liked: "yes",
          tolerated: "no",
          adverse_reactions: "Зуд, расчёсы за ушами",
          price: 420.0,
          notes: "Появилась аллергическая реакция, курица исключена",
          created_at: new Date().toISOString(),
        },
        {
          id: nextId(),
          pet_id: barsikId,
          food_name: "Мясные палочки с лососем",
          brand: "Мнямс",
          kind: "treat",
          date: "2026-10-14",
          liked: "yes",
          tolerated: "yes",
          adverse_reactions: null,
          price: 190.0,
          notes: "Любимое лакомство",
          created_at: new Date().toISOString(),
        }
      );

      const d1 = addDays(today, 1);
      const d5 = addDays(today, 5);
      store.reminders.push(
        {
          id: nextId(),
          pet_id: barsikId,
          title: "Приём у ветеринара (плановый чекап)",
          reminder_type: "vet_visit",
          due_date: d1,
          at: `${d1}T12:00:00+03:00`,
          status: "pending",
          is_completed: false,
        },
        {
          id: nextId(),
          pet_id: barsikId,
          title: "Обработка каплями от блох и клещей",
          reminder_type: "procedure",
          due_date: d5,
          at: `${d5}T10:00:00+03:00`,
          status: "pending",
          is_completed: false,
          interval_days: 30,
        }
      );

      store.documents.push(
        {
          id: nextId(),
          pet_id: barsikId,
          title: "Международный ветеринарный паспорт",
          doc_type: "passport",
          date: "2023-09-01",
          file_name: "barsik_vet_passport.pdf",
          file_data: "",
        },
        {
          id: nextId(),
          pet_id: barsikId,
          title: "Биохимический анализ крови (август)",
          doc_type: "conclusion",
          date: "2026-08-15",
          file_name: "blood_test_barsik.pdf",
          file_data: "",
        }
      );

      store.shopping_items.push(
        { id: nextId(), pet_id: barsikId, title: "Сухой корм Grandorf 2 кг", quantity: "1 уп", is_done: false },
        { id: nextId(), pet_id: barsikId, title: "Древесный эко-наполнитель", quantity: "15 л", is_done: true, bought_by: "Илья" },
        { id: nextId(), pet_id: barsikId, title: "Когтеточка из джута угловая", quantity: "1 шт", is_done: false }
      );

      store.activities.push(
        { id: nextId(), pet_id: barsikId, actor: "Илья", action: "Покормил Барсика утренней порцией", icon: "🍽️", at: new Date().toISOString() },
        { id: nextId(), pet_id: barsikId, actor: "Илья", action: "Измерил вес: 4.6 кг", icon: "⚖️", at: new Date(Date.now() - 3600000 * 5).toISOString() }
      );
    }

    const lunaId = 2;
    if (!store.pets.some((p) => p.id === lunaId)) {
      store.pets.push({
        id: lunaId,
        owner_id: user.id,
        name: "Луна",
        species: "Кошка",
        breed: "Метис",
        birth_date: "2025-02-16",
        sex: "Самка",
        sterilized: false,
        microchip_number: null,
        notes: "Очень общительная и игривая, любит запрыгивать на плечи",
        marks: "",
        photo_file_id: null,
        clinic_url: "https://dobry-doctor.example.ru",
        doctor_name: "А. Соколова",
        avatar_bg: "peach",
        avatar_accessory: "none",
        share_code: "PET-LUNA-4X91-W7M2",
      });

      store.health_records.push({
        id: nextId(),
        pet_id: lunaId,
        record_type: "vet_visit",
        event_date: "2026-09-28",
        title: "Первичный осмотр котенка",
        clinic: "Добрый доктор",
        doctor: "А. Соколова",
        vet_conclusion: "Развитие соответствует возрасту, здорова",
      });

      store.weights.push(
        { id: nextId(), pet_id: lunaId, date: "2026-08-16", kg: 3.0 },
        { id: nextId(), pet_id: lunaId, date: "2026-10-14", kg: 3.2 }
      );

      store.meal_plans.push(
        { id: nextId(), pet_id: lunaId, food: "Monge Kitten влажный корм, 85 г", time: "09:00", end_time: null, notes: "Утреннее кормление", completed_on: null },
        { id: nextId(), pet_id: lunaId, food: "Monge Kitten влажный корм, 85 г", time: "18:30", end_time: null, notes: "Вечернее кормление", completed_on: null }
      );

      store.documents.push({
        id: nextId(),
        pet_id: lunaId,
        title: "Свидетельство о чипировании и вакцинации",
        doc_type: "passport",
        date: "2025-05-20",
        file_name: "luna_chip_certificate.pdf",
        file_data: "",
      });
    }
  } else {
    const rexId = 3;
    if (!store.pets.some((p) => p.id === rexId)) {
      store.pets.push({
        id: rexId,
        owner_id: user.id,
        name: "Рекс",
        species: "Собака",
        breed: "Немецкая овчарка",
        birth_date: "2022-04-10",
        sex: "Самец",
        sterilized: true,
        microchip_number: "643094100099881",
        notes: "Обучен курсу ОКД, знает все команды. Очень преданный, обожает плавать и бегать за мячом.",
        marks: "Чувствительное пищеварение, только беззерновой рацион",
        photo_file_id: null,
        clinic_url: "https://hatiko-vet.example.ru",
        doctor_name: "В. М. Белов",
        avatar_bg: "mint",
        avatar_accessory: "crown",
        share_code: "PET-REXX-3F88-P9D1",
      });

      store.health_records.push(
        {
          id: nextId(),
          pet_id: rexId,
          record_type: "vaccination",
          event_date: "2026-05-15",
          title: "Вакцинация Нобивак DHPPi + Rabies",
          medicine_name: "Nobivac DHPPi + R (бешенство)",
          clinic: "Хатико ВетСервис",
          doctor: "В. М. Белов",
          result: "Вакцинация прошла без осложнений",
          comment: "Ежегодная комплексная вакцинация",
          next_date: "2027-05-15",
        },
        {
          id: nextId(),
          pet_id: rexId,
          record_type: "parasite_treatment",
          event_date: "2026-08-01",
          title: "Защита от клещей и блох",
          medicine_name: "Бравекто 20–40 кг",
          comment: "Таблетка длительного действия на 12 недель",
          next_date: "2026-11-01",
        },
        {
          id: nextId(),
          pet_id: rexId,
          record_type: "vet_visit",
          event_date: "2026-09-10",
          title: "Ежегодный кардио-чекап овчарки",
          clinic: "Хатико ВетСервис",
          doctor: "В. М. Белов",
          vet_conclusion: "ЭхоКГ без патологий, ритм синусовый, сердце в отличной форме",
        }
      );

      store.weights.push(
        { id: nextId(), pet_id: rexId, date: "2026-05-10", kg: 34.0 },
        { id: nextId(), pet_id: rexId, date: "2026-07-10", kg: 34.8 },
        { id: nextId(), pet_id: rexId, date: "2026-09-10", kg: 35.2 },
        { id: nextId(), pet_id: rexId, date: "2026-10-15", kg: 35.5 }
      );

      store.prescriptions.push({
        id: nextId(),
        pet_id: rexId,
        name: "Хондропротекторы Stride Plus",
        dose: "4 мл в утреннее кормление",
        start_date: "2026-09-15",
        duration: "60 дней",
        times: "08:00",
        status: "Активно",
      });

      const rMp1Id = nextId();
      store.meal_plans.push(
        {
          id: rMp1Id,
          pet_id: rexId,
          food: "Говядина с кабачком и рисом, 450 г",
          time: "08:00",
          end_time: null,
          notes: "Добавить в порцию витамины для суставов",
          completed_on: today,
        },
        {
          id: nextId(),
          pet_id: rexId,
          food: "Сухой корм Acana Grass-Fed Lamb, 300 г",
          time: "20:00",
          end_time: null,
          notes: "После вечерней полуторачасовой прогулки",
          completed_on: null,
        }
      );

      store.feeding_logs.push({
        id: nextId(),
        pet_id: rexId,
        food: "Говядина с кабачком и рисом, 450 г",
        amount: "450 г",
        notes: "Съел с отличным аппетитом",
        meal_plan_id: rMp1Id,
        completion_day: today,
        actor: "Анна",
        at: new Date().toISOString(),
      });

      store.nutrition_logs.push(
        {
          id: nextId(),
          pet_id: rexId,
          food_name: "Acana Grass-Fed Lamb беззерновой",
          brand: "Acana",
          kind: "food",
          date: "2026-09-15",
          liked: "yes",
          tolerated: "yes",
          adverse_reactions: null,
          price: 8200.0,
          notes: "Идеально подходит для чувствительного ЖКТ овчарки",
          created_at: new Date().toISOString(),
        },
        {
          id: nextId(),
          pet_id: rexId,
          food_name: "Сушёное говяжье лёгкое кусочками",
          brand: "Деревенские лакомства",
          kind: "treat",
          date: "2026-10-05",
          liked: "yes",
          tolerated: "yes",
          adverse_reactions: null,
          price: 340.0,
          notes: "Используется для поощрения на дрессировочной площадке",
          created_at: new Date().toISOString(),
        }
      );

      const d3 = addDays(today, 3);
      store.reminders.push(
        {
          id: nextId(),
          pet_id: rexId,
          title: "Вечерняя тренировка ОКД на площадке",
          reminder_type: "procedure",
          due_date: today,
          at: `${today}T19:00:00+03:00`,
          status: "pending",
          is_completed: false,
        },
        {
          id: nextId(),
          pet_id: rexId,
          title: "Стрижка когтей и гигиена ушей",
          reminder_type: "procedure",
          due_date: d3,
          at: `${d3}T11:00:00+03:00`,
          status: "pending",
          is_completed: false,
          interval_days: 14,
        }
      );

      store.documents.push(
        {
          id: nextId(),
          pet_id: rexId,
          title: "Родословная РКФ / Свидетельство о происхождении",
          doc_type: "passport",
          date: "2022-06-01",
          file_name: "rkf_pedigree_rex.pdf",
          file_data: "",
        },
        {
          id: nextId(),
          pet_id: rexId,
          title: "Международный ветеринарный паспорт",
          doc_type: "passport",
          date: "2022-05-20",
          file_name: "rex_passport.pdf",
          file_data: "",
        }
      );

      store.shopping_items.push(
        { id: nextId(), pet_id: rexId, title: "Шлейка анатомическая эргономичная", quantity: "размер L", is_done: true, bought_by: "Анна" },
        { id: nextId(), pet_id: rexId, title: "Светящийся ошейник для вечерних прогулок", quantity: "1 шт", is_done: false },
        { id: nextId(), pet_id: rexId, title: "Мяч Chuckit Ultra Ball сверхпрочный", quantity: "2 шт", is_done: false }
      );
    }

    const miloId = 4;
    if (!store.pets.some((p) => p.id === miloId)) {
      store.pets.push({
        id: miloId,
        owner_id: user.id,
        name: "Майло",
        species: "Собака",
        breed: "Вельш-корги пемброк",
        birth_date: "2024-11-20",
        sex: "Самец",
        sterilized: false,
        microchip_number: null,
        notes: "Очень весёлый и дружелюбный щенок корги, обожает обниматься и выпрашивать внимание",
        marks: "",
        photo_file_id: null,
        clinic_url: "https://hatiko-vet.example.ru",
        doctor_name: "В. М. Белов",
        avatar_bg: "lavender",
        avatar_accessory: "bow",
        share_code: "PET-MILO-6A72-Q2B4",
      });

      store.health_records.push({
        id: nextId(),
        pet_id: miloId,
        record_type: "vaccination",
        event_date: "2026-07-10",
        title: "Вакцинация Эурикан DHPPi2-L",
        medicine_name: "Eurican DHPPi2-L",
        clinic: "Хатико ВетСервис",
        doctor: "В. М. Белов",
        result: "Перенёс без побочных эффектов",
        next_date: "2027-07-10",
      });

      store.weights.push(
        { id: nextId(), pet_id: miloId, date: "2026-07-20", kg: 10.8 },
        { id: nextId(), pet_id: miloId, date: "2026-09-20", kg: 11.5 },
        { id: nextId(), pet_id: miloId, date: "2026-10-16", kg: 12.0 }
      );

      store.meal_plans.push(
        { id: nextId(), pet_id: miloId, food: "Корм Farmina N&D Puppy Mini, 120 г", time: "08:30", end_time: null, notes: "Для щенков мелких пород", completed_on: null },
        { id: nextId(), pet_id: miloId, food: "Корм Farmina N&D Puppy Mini, 120 г", time: "18:30", end_time: null, notes: "Вечерняя порция", completed_on: null }
      );

      store.documents.push({
        id: nextId(),
        pet_id: miloId,
        title: "Щенячья метрика РКФ",
        doc_type: "passport",
        date: "2025-01-15",
        file_name: "milo_puppy_card.pdf",
        file_data: "",
      });
    }
  }

  saveStore();
  return user;
}

// Seed both demo accounts on startup
seedDemoAccount(1);
seedDemoAccount(2);

function makeToken(userId: number): string {
  const payload = Buffer.from(JSON.stringify({ sub: String(userId), iat: Date.now() })).toString("base64url");
  const sig = crypto.createHmac("sha256", "PETCARE_SECRET").update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function parseToken(authHeader?: string): UserRecord | null {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  try {
    const parts = token.split(".");
    if (parts.length >= 2) {
      const decoded = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf-8"));
      const userId = Number(decoded.sub);
      const user = store.users.find((u) => u.id === userId);
      if (user) return user;
    }
  } catch {}
  return store.users[0] || null;
}

function userHasPetAccess(petId: number, userId: number): boolean {
  const pet = store.pets.find((p) => p.id === petId);
  if (!pet) return false;
  if (pet.owner_id === userId) return true;
  return store.pet_members.some((m) => m.pet_id === petId && m.user_id === userId);
}

function formatPetOut(pet: PetRecord, currentUserId: number) {
  const members = store.pet_members.filter((m) => m.pet_id === pet.id);
  const memberUsers = members.map((m) => {
    const u = store.users.find((usr) => usr.id === m.user_id);
    return {
      id: m.id,
      user_id: m.user_id,
      name: u?.full_name || "Совладелец",
      email: u?.email || "",
      role: m.role === "co_owner" ? "Совместный уход" : m.role,
      joined_at: m.joined_at,
    };
  });
  return {
    ...pet,
    is_shared: pet.owner_id !== currentUserId || members.length > 0,
    co_owners: memberUsers,
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === "MY_GEMINI_API_KEY" || key.trim() === "") return null;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "30mb" }));
  app.use(express.urlencoded({ extended: true, limit: "30mb" }));

  const requireUser = (req: Request, res: Response, next: NextFunction) => {
    const user = parseToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ detail: "Требуется авторизация" });
      return;
    }
    (req as any).user = user;
    next();
  };

  // 1. AUTH ROUTES
  app.post("/api/v1/auth/register", (req: Request, res: Response) => {
    const { full_name, email, password, timezone } = req.body || {};
    if (!email || !password) {
      res.status(400).json({ detail: "Укажите электронную почту и пароль" });
      return;
    }
    const cleanEmail = String(email).trim().toLowerCase();
    if (store.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      res.status(400).json({ detail: "Пользователь с таким email уже существует" });
      return;
    }
    const newUser: UserRecord = {
      id: nextId(),
      full_name: (full_name || "Владелец").trim(),
      email: cleanEmail,
      password_hash: hashPassword(password),
      timezone: timezone || "Europe/Moscow",
    };
    store.users.push(newUser);
    saveStore();
    const token = makeToken(newUser.id);
    res.status(201).json({
      access_token: token,
      token_type: "bearer",
      user: { id: newUser.id, full_name: newUser.full_name, email: newUser.email, timezone: newUser.timezone },
    });
  });

  app.post("/api/v1/auth/login", (req: Request, res: Response) => {
    const { email, password } = req.body || {};
    const cleanEmail = String(email || "").trim().toLowerCase();

    if (cleanEmail === "demo1@petcare.app" || cleanEmail === "demo1@petcare.local") {
      const u = seedDemoAccount(1);
      res.json({
        access_token: makeToken(u.id),
        token_type: "bearer",
        user: { id: u.id, full_name: u.full_name, email: u.email, timezone: u.timezone },
      });
      return;
    }
    if (cleanEmail === "demo2@petcare.app" || cleanEmail === "demo2@petcare.local") {
      const u = seedDemoAccount(2);
      res.json({
        access_token: makeToken(u.id),
        token_type: "bearer",
        user: { id: u.id, full_name: u.full_name, email: u.email, timezone: u.timezone },
      });
      return;
    }

    const user = store.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!user || user.password_hash !== hashPassword(String(password || ""))) {
      res.status(401).json({ detail: "Неверный email или пароль" });
      return;
    }
    res.json({
      access_token: makeToken(user.id),
      token_type: "bearer",
      user: { id: user.id, full_name: user.full_name, email: user.email, timezone: user.timezone },
    });
  });

  app.post("/api/v1/auth/demo-login/:accountId", (req: Request, res: Response) => {
    const accId = Number(req.params.accountId) === 2 ? 2 : 1;
    const u = seedDemoAccount(accId);
    res.json({
      access_token: makeToken(u.id),
      token_type: "bearer",
      user: { id: u.id, full_name: u.full_name, email: u.email, timezone: u.timezone },
    });
  });

  app.get(["/api/v1/auth/session", "/api/v1/auth/me"], requireUser, (req: Request, res: Response) => {
    const u = (req as any).user as UserRecord;
    res.json({ id: u.id, full_name: u.full_name, email: u.email, timezone: u.timezone });
  });

  const updateUserHandler = (req: Request, res: Response) => {
    const u = (req as any).user as UserRecord;
    const { full_name, email, timezone, password } = req.body || {};
    if (full_name) u.full_name = String(full_name).trim();
    if (email) u.email = String(email).trim();
    if (timezone) u.timezone = String(timezone).trim();
    if (password && String(password).trim().length >= 4) {
      u.password_hash = hashPassword(String(password).trim());
    }
    saveStore();
    res.json({ id: u.id, full_name: u.full_name, email: u.email, timezone: u.timezone });
  };

  app.put("/api/v1/auth/user", requireUser, updateUserHandler);
  app.patch("/api/v1/auth/profile", requireUser, updateUserHandler);

  // 2. PETS & JOINT CARE ROUTES
  app.get("/api/v1/pets", requireUser, (req: Request, res: Response) => {
    const u = (req as any).user as UserRecord;
    const memberPetIds = store.pet_members.filter((m) => m.user_id === u.id).map((m) => m.pet_id);
    const pets = store.pets.filter((p) => p.owner_id === u.id || memberPetIds.includes(p.id));
    res.json(pets.map((p) => formatPetOut(p, u.id)));
  });

  app.post("/api/v1/pets", requireUser, (req: Request, res: Response) => {
    const u = (req as any).user as UserRecord;
    const b = req.body || {};
    const newPet: PetRecord = {
      id: nextId(),
      owner_id: u.id,
      name: String(b.name || "Питомец").trim(),
      species: String(b.species || "Кот").trim(),
      breed: String(b.breed || "Метис").trim(),
      birth_date: b.birth_date || todayStr(),
      sex: b.sex || "Неизвестно",
      sterilized: Boolean(b.sterilized),
      microchip_number: b.microchip_number || null,
      notes: b.notes || null,
      marks: b.marks || null,
      photo_file_id: b.photo_file_id || b.photo_data || null,
      clinic_url: b.clinic_url || null,
      doctor_name: b.doctor_name || null,
      avatar_bg: b.avatar_bg || "lavender",
      avatar_accessory: b.avatar_accessory || "none",
      share_code: b.share_code || generateShareCode(),
    };
    store.pets.push(newPet);
    store.activities.unshift({
      id: nextId(),
      pet_id: newPet.id,
      actor: u.full_name,
      action: `Добавил(а) питомца ${newPet.name}`,
      icon: "🐾",
      at: new Date().toISOString(),
    });
    saveStore();
    res.status(201).json(formatPetOut(newPet, u.id));
  });

  app.post("/api/v1/pets/join-by-code", requireUser, (req: Request, res: Response) => {
    const u = (req as any).user as UserRecord;
    const code = String(req.body?.invite_code || "").trim().toUpperCase().replace(/\s+/g, "");
    if (!code) {
      res.status(400).json({ detail: "Введите код совместного ухода" });
      return;
    }
    const pet = store.pets.find((p) => (p.share_code || "").toUpperCase() === code);
    if (!pet) {
      res.status(404).json({ detail: "Питомец с таким кодом не найден. Проверьте правильность кода." });
      return;
    }
    if (pet.owner_id !== u.id && !store.pet_members.some((m) => m.pet_id === pet.id && m.user_id === u.id)) {
      store.pet_members.push({
        id: nextId(),
        pet_id: pet.id,
        user_id: u.id,
        role: "co_owner",
        joined_at: new Date().toISOString(),
      });
      store.activities.unshift({
        id: nextId(),
        pet_id: pet.id,
        actor: u.full_name || "Совладелец",
        action: `Подключился(лась) к совместному уходу за ${pet.name}`,
        icon: "🐾",
        at: new Date().toISOString(),
      });
      saveStore();
    }
    res.json(formatPetOut(pet, u.id));
  });

  app.get("/api/v1/pets/:petId", requireUser, (req: Request, res: Response) => {
    const u = (req as any).user as UserRecord;
    const petId = Number(req.params.petId);
    const pet = store.pets.find((p) => p.id === petId);
    if (!pet || !userHasPetAccess(petId, u.id)) {
      res.status(404).json({ detail: "Питомец не найден" });
      return;
    }
    res.json({
      ...formatPetOut(pet, u.id),
      health_records: store.health_records.filter((x) => x.pet_id === petId),
      nutrition_logs: store.nutrition_logs.filter((x) => x.pet_id === petId),
      reminders: store.reminders.filter((x) => x.pet_id === petId),
      meal_plans: store.meal_plans.filter((x) => x.pet_id === petId),
      feeding_logs: store.feeding_logs.filter((x) => x.pet_id === petId),
      weights: store.weights.filter((x) => x.pet_id === petId),
      prescriptions: store.prescriptions.filter((x) => x.pet_id === petId),
      documents: store.documents.filter((x) => x.pet_id === petId),
      shopping_items: store.shopping_items.filter((x) => x.pet_id === petId),
      activities: store.activities.filter((x) => x.pet_id === petId).slice(0, 50),
    });
  });

  const updatePetHandler = (req: Request, res: Response) => {
    const u = (req as any).user as UserRecord;
    const petId = Number(req.params.petId);
    const pet = store.pets.find((p) => p.id === petId);
    if (!pet || !userHasPetAccess(petId, u.id)) {
      res.status(404).json({ detail: "Питомец не найден" });
      return;
    }
    const b = req.body || {};
    const fields = [
      "name",
      "species",
      "breed",
      "birth_date",
      "sex",
      "sterilized",
      "microchip_number",
      "notes",
      "marks",
      "photo_file_id",
      "clinic_url",
      "doctor_name",
      "avatar_bg",
      "avatar_accessory",
    ];
    for (const k of fields) {
      if (b[k] !== undefined && b[k] !== null) {
        (pet as any)[k] = b[k];
      }
    }
    if (b.photo_data !== undefined && b.photo_data !== null) {
      pet.photo_file_id = b.photo_data;
    }
    saveStore();
    res.json(formatPetOut(pet, u.id));
  };

  app.put("/api/v1/pets/:petId", requireUser, updatePetHandler);
  app.patch("/api/v1/pets/:petId", requireUser, updatePetHandler);

  app.delete("/api/v1/pets/:petId", requireUser, (req: Request, res: Response) => {
    const u = (req as any).user as UserRecord;
    const petId = Number(req.params.petId);
    const pet = store.pets.find((p) => p.id === petId);
    if (!pet || !userHasPetAccess(petId, u.id)) {
      res.status(404).json({ detail: "Питомец не найден" });
      return;
    }
    if (pet.owner_id === u.id) {
      store.pets = store.pets.filter((p) => p.id !== petId);
    } else {
      store.pet_members = store.pet_members.filter((m) => !(m.pet_id === petId && m.user_id === u.id));
    }
    saveStore();
    res.status(204).end();
  });

  // 3. HEALTH, WEIGHTS, PRESCRIPTIONS
  app.post("/api/v1/pets/:petId/health-records", requireUser, (req: Request, res: Response) => {
    const u = (req as any).user as UserRecord;
    const petId = Number(req.params.petId);
    if (!userHasPetAccess(petId, u.id)) {
      res.status(404).json({ detail: "Питомец не найден" });
      return;
    }
    const b = req.body || {};
    const rec = {
      id: nextId(),
      pet_id: petId,
      record_type: b.record_type || "other",
      event_date: b.event_date || todayStr(),
      title: b.title || "Запись",
      weight: b.weight ?? null,
      vet_conclusion: b.vet_conclusion || null,
      medicine_name: b.medicine_name || null,
      clinic: b.clinic || null,
      doctor: b.doctor || null,
      result: b.result || null,
      comment: b.comment || null,
      next_date: b.next_date || null,
      file_name: b.file_name || b.attachment_name || null,
      file_data: b.file_data || b.attachment_data || null,
    };
    store.health_records.push(rec);
    if (rec.weight) {
      store.weights.push({ id: nextId(), pet_id: petId, date: rec.event_date, kg: Number(rec.weight) });
    }
    saveStore();
    res.status(201).json(rec);
  });

  app.get("/api/v1/pets/:petId/health-records", requireUser, (req: Request, res: Response) => {
    const petId = Number(req.params.petId);
    res.json(store.health_records.filter((x) => x.pet_id === petId));
  });

  app.delete("/api/v1/health-records/:id", requireUser, (req: Request, res: Response) => {
    const id = Number(req.params.id);
    store.health_records = store.health_records.filter((x) => x.id !== id);
    saveStore();
    res.status(204).end();
  });

  app.post("/api/v1/pets/:petId/weights", requireUser, (req: Request, res: Response) => {
    const petId = Number(req.params.petId);
    const { date, kg } = req.body || {};
    const w = { id: nextId(), pet_id: petId, date: date || todayStr(), kg: Number(kg) };
    store.weights.push(w);
    saveStore();
    res.status(201).json(w);
  });

  app.get("/api/v1/pets/:petId/weights", requireUser, (req: Request, res: Response) => {
    const petId = Number(req.params.petId);
    res.json(store.weights.filter((x) => x.pet_id === petId));
  });

  app.delete("/api/v1/weights/:id", requireUser, (req: Request, res: Response) => {
    const id = Number(req.params.id);
    store.weights = store.weights.filter((x) => x.id !== id);
    saveStore();
    res.status(204).end();
  });

  app.post("/api/v1/pets/:petId/prescriptions", requireUser, (req: Request, res: Response) => {
    const petId = Number(req.params.petId);
    const b = req.body || {};
    const pr = {
      id: nextId(),
      pet_id: petId,
      name: b.name || "Препарат",
      dose: b.dose || "",
      start_date: b.start_date || todayStr(),
      duration: b.duration || "",
      times: b.times || "",
      status: b.status || "Активно",
    };
    store.prescriptions.push(pr);
    saveStore();
    res.status(201).json(pr);
  });

  app.get("/api/v1/pets/:petId/prescriptions", requireUser, (req: Request, res: Response) => {
    const petId = Number(req.params.petId);
    res.json(store.prescriptions.filter((x) => x.pet_id === petId));
  });

  app.delete("/api/v1/prescriptions/:id", requireUser, (req: Request, res: Response) => {
    const id = Number(req.params.id);
    store.prescriptions = store.prescriptions.filter((x) => x.id !== id);
    saveStore();
    res.status(204).end();
  });

  // 4. NUTRITION: MEAL PLANS, FEEDING LOGS, NUTRITION JOURNAL
  app.post("/api/v1/pets/:petId/meal-plans", requireUser, (req: Request, res: Response) => {
    const petId = Number(req.params.petId);
    const b = req.body || {};
    const plan = {
      id: nextId(),
      pet_id: petId,
      food: b.food,
      time: b.time,
      end_time: b.end_time || null,
      notes: b.notes || "",
      completed_on: null,
    };
    store.meal_plans.push(plan);
    saveStore();
    res.status(201).json(plan);
  });

  app.get("/api/v1/pets/:petId/meal-plans", requireUser, (req: Request, res: Response) => {
    const petId = Number(req.params.petId);
    res.json(store.meal_plans.filter((x) => x.pet_id === petId));
  });

  app.patch("/api/v1/meal-plans/:planId/toggle", requireUser, (req: Request, res: Response) => {
    const planId = Number(req.params.planId);
    const plan = store.meal_plans.find((x) => x.id === planId);
    if (!plan) {
      res.status(404).json({ detail: "План кормления не найден" });
      return;
    }
    const completedOn = (req.query.completed_on as string) ?? req.body?.completed_on ?? null;
    plan.completed_on = completedOn || null;
    saveStore();
    res.json(plan);
  });

  app.delete("/api/v1/meal-plans/:planId", requireUser, (req: Request, res: Response) => {
    const planId = Number(req.params.planId);
    store.meal_plans = store.meal_plans.filter((x) => x.id !== planId);
    saveStore();
    res.status(204).end();
  });

  app.post("/api/v1/pets/:petId/feeding-logs", requireUser, (req: Request, res: Response) => {
    const u = (req as any).user as UserRecord;
    const petId = Number(req.params.petId);
    const b = req.body || {};
    const log = {
      id: nextId(),
      pet_id: petId,
      food: b.food,
      amount: b.amount || "",
      notes: b.notes || "",
      meal_plan_id: b.meal_plan_id || null,
      reminder_id: b.reminder_id || null,
      completion_day: b.completion_day || null,
      actor: b.actor || u.full_name || "Владелец",
      at: b.at || new Date().toISOString(),
    };
    store.feeding_logs.push(log);
    saveStore();
    res.status(201).json(log);
  });

  app.get("/api/v1/pets/:petId/feeding-logs", requireUser, (req: Request, res: Response) => {
    const petId = Number(req.params.petId);
    res.json(store.feeding_logs.filter((x) => x.pet_id === petId));
  });

  app.delete("/api/v1/feeding-logs/:logId", requireUser, (req: Request, res: Response) => {
    const logId = Number(req.params.logId);
    store.feeding_logs = store.feeding_logs.filter((x) => x.id !== logId);
    saveStore();
    res.status(204).end();
  });

  app.post("/api/v1/pets/:petId/nutrition", requireUser, (req: Request, res: Response) => {
    const petId = Number(req.params.petId);
    const b = req.body || {};
    const item = {
      id: nextId(),
      pet_id: petId,
      food_name: b.food_name || b.food || "Корм",
      brand: b.brand || "",
      kind: b.kind || b.food_type || "food",
      liked: b.liked === true ? "yes" : b.liked === false ? "no" : b.liked || "unknown",
      tolerated: b.tolerated === true ? "yes" : b.tolerated === false ? "no" : b.tolerated || "unknown",
      adverse_reactions: b.adverse_reactions || null,
      price: b.price ?? null,
      notes: b.notes || b.comment || "",
      date: b.date || b.event_date || todayStr(),
      created_at: new Date().toISOString(),
    };
    store.nutrition_logs.push(item);
    saveStore();
    res.status(201).json(item);
  });

  app.get("/api/v1/pets/:petId/nutrition", requireUser, (req: Request, res: Response) => {
    const petId = Number(req.params.petId);
    res.json(store.nutrition_logs.filter((x) => x.pet_id === petId));
  });

  app.delete("/api/v1/nutrition/:itemId", requireUser, (req: Request, res: Response) => {
    const itemId = Number(req.params.itemId);
    store.nutrition_logs = store.nutrition_logs.filter((x) => x.id !== itemId);
    saveStore();
    res.status(204).end();
  });

  // 5. REMINDERS & CARE EVENTS
  app.get("/api/v1/reminders", requireUser, (req: Request, res: Response) => {
    const u = (req as any).user as UserRecord;
    const memberPetIds = store.pet_members.filter((m) => m.user_id === u.id).map((m) => m.pet_id);
    const userPetIds = store.pets
      .filter((p) => p.owner_id === u.id || memberPetIds.includes(p.id))
      .map((p) => p.id);
    res.json(store.reminders.filter((r) => userPetIds.includes(r.pet_id)));
  });

  app.post("/api/v1/pets/:petId/reminders", requireUser, (req: Request, res: Response) => {
    const petId = Number(req.params.petId);
    const b = req.body || {};
    const dueDate = b.due_date || (b.at ? String(b.at).slice(0, 10) : todayStr());
    const rem = {
      id: nextId(),
      pet_id: petId,
      title: b.title || "Напоминание",
      reminder_type: b.reminder_type || "procedure",
      due_date: dueDate,
      due_time: b.due_time || null,
      at: b.at || b.due_at || `${dueDate}T12:00:00+03:00`,
      interval_days: b.interval_days || null,
      interval_months: b.interval_months || null,
      food: b.food || null,
      status: b.status || "pending",
      is_completed: b.status === "completed",
      done_by: null,
      completed_at: null,
    };
    store.reminders.push(rem);
    saveStore();
    res.status(201).json(rem);
  });

  const reminderActionHandler = (req: Request, res: Response) => {
    const u = (req as any).user as UserRecord;
    const remId = Number(req.params.reminderId);
    const rem = store.reminders.find((r) => r.id === remId);
    if (!rem) {
      res.status(404).json({ detail: "Напоминание не найдено" });
      return;
    }
    const b = req.body || {};
    if (b.at || b.due_at) {
      rem.at = b.at || b.due_at;
      rem.due_date = String(rem.at).slice(0, 10);
    }
    if (b.status) {
      rem.status = b.status;
      rem.is_completed = b.status === "completed";
      if (b.status === "pending") {
        rem.done_by = null;
        rem.completed_at = null;
      } else {
        rem.done_by = b.done_by || u.full_name || "Владелец";
        rem.completed_at = new Date().toISOString();
      }
    }
    saveStore();
    res.json(rem);
  };

  app.patch("/api/v1/reminders/:reminderId/action", requireUser, reminderActionHandler);
  app.patch("/api/v1/reminders/:reminderId", requireUser, reminderActionHandler);
  app.patch("/api/v1/reminders/:reminderId/complete", requireUser, (req: Request, res: Response) => {
    req.body = { status: "completed" };
    reminderActionHandler(req, res);
  });

  app.delete("/api/v1/reminders/:reminderId", requireUser, (req: Request, res: Response) => {
    const remId = Number(req.params.reminderId);
    store.reminders = store.reminders.filter((r) => r.id !== remId);
    saveStore();
    res.status(204).end();
  });

  // 6. DOCUMENTS
  app.post("/api/v1/pets/:petId/documents", requireUser, (req: Request, res: Response) => {
    const petId = Number(req.params.petId);
    const b = req.body || {};
    const doc = {
      id: nextId(),
      pet_id: petId,
      title: b.title || "Документ",
      doc_type: b.doc_type || "other",
      date: b.date || todayStr(),
      file_name: b.file_name || "document",
      file_data: b.file_data || "",
    };
    store.documents.push(doc);
    saveStore();
    res.status(201).json(doc);
  });

  app.get("/api/v1/pets/:petId/documents", requireUser, (req: Request, res: Response) => {
    const petId = Number(req.params.petId);
    res.json(store.documents.filter((d) => d.pet_id === petId));
  });

  app.delete("/api/v1/documents/:docId", requireUser, (req: Request, res: Response) => {
    const docId = Number(req.params.docId);
    store.documents = store.documents.filter((d) => d.id !== docId);
    saveStore();
    res.status(204).end();
  });

  // 7. SHOPPING
  app.post("/api/v1/pets/:petId/shopping", requireUser, (req: Request, res: Response) => {
    const petId = Number(req.params.petId);
    const b = req.body || {};
    const item = {
      id: nextId(),
      pet_id: petId,
      title: b.title,
      quantity: b.quantity || "",
      is_done: false,
      bought_by: null,
    };
    store.shopping_items.push(item);
    saveStore();
    res.status(201).json(item);
  });

  app.get("/api/v1/pets/:petId/shopping", requireUser, (req: Request, res: Response) => {
    const petId = Number(req.params.petId);
    res.json(store.shopping_items.filter((s) => s.pet_id === petId));
  });

  app.patch("/api/v1/shopping/:itemId/toggle", requireUser, (req: Request, res: Response) => {
    const u = (req as any).user as UserRecord;
    const itemId = Number(req.params.itemId);
    const item = store.shopping_items.find((s) => s.id === itemId);
    if (!item) {
      res.status(404).json({ detail: "Товар не найден" });
      return;
    }
    item.is_done = !item.is_done;
    item.bought_by = item.is_done ? u.full_name : null;
    saveStore();
    res.json(item);
  });

  app.delete("/api/v1/shopping/:itemId", requireUser, (req: Request, res: Response) => {
    const itemId = Number(req.params.itemId);
    store.shopping_items = store.shopping_items.filter((s) => s.id !== itemId);
    saveStore();
    res.status(204).end();
  });

  // 8. ACTIVITY LOG
  app.post("/api/v1/pets/:petId/activity", requireUser, (req: Request, res: Response) => {
    const u = (req as any).user as UserRecord;
    const petId = Number(req.params.petId);
    const b = req.body || {};
    const act = {
      id: nextId(),
      pet_id: petId,
      actor: b.actor || u.full_name || "Владелец",
      action: b.action,
      icon: b.icon || "🐾",
      at: b.at || new Date().toISOString(),
    };
    store.activities.unshift(act);
    saveStore();
    res.status(201).json(act);
  });

  app.get("/api/v1/pets/:petId/activity", requireUser, (req: Request, res: Response) => {
    const petId = Number(req.params.petId);
    res.json(store.activities.filter((a) => a.pet_id === petId).slice(0, 50));
  });

  // 9. AI DOCUMENT RECOGNITION
  app.post("/api/v1/documents/recognize", requireUser, async (req: Request, res: Response) => {
    const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    const limit = 10 * 1024 * 1024;
    let photo: Buffer = Buffer.alloc(0);
    let mimeType = "";

    if (req.is("multipart/form-data")) {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      const buf = Buffer.concat(chunks);
      const contentType = req.headers["content-type"] || "";
      const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
      if (boundaryMatch && buf.length > 0) {
        const headerEnd = buf.indexOf("\r\n\r\n");
        if (headerEnd !== -1) {
          const partHeader = buf.subarray(0, headerEnd).toString("utf-8");
          const ctMatch = partHeader.match(/Content-Type:\s*([^\r\n]+)/i);
          if (ctMatch) mimeType = ctMatch[1].trim();
          const bodyStart = headerEnd + 4;
          const boundaryBytes = Buffer.from("\r\n--" + (boundaryMatch[1] || boundaryMatch[2]));
          const bodyEnd = buf.indexOf(boundaryBytes, bodyStart);
          photo = bodyEnd !== -1 ? buf.subarray(bodyStart, bodyEnd) : buf.subarray(bodyStart);
        }
      }
    }

    if (!allowedTypes.has(mimeType)) {
      res.status(415).json({ detail: "Поддерживаются JPG, PNG и WebP" });
      return;
    }
    if (!photo || photo.length === 0) {
      res.status(400).json({ detail: "Файл пуст" });
      return;
    }
    if (photo.length > limit) {
      res.status(413).json({ detail: "Максимальный размер — 10 МБ" });
      return;
    }

    try {
      const llmProxyUrl = (
        process.env.LLM_PROXY_URL || "https://llm-proxy.spirit.t-education.com"
      ).replace(/\/+$/, "");
      const llmApiKey =
        process.env.LLM_API_KEY ||
        process.env.VISION_API_KEY ||
        process.env.OPENAI_API_KEY ||
        "";
      const llmModel = process.env.LLM_MODEL || "gpt-4o-mini";

      if (llmApiKey) {
        const dataUrl = `data:${mimeType};base64,${photo.toString("base64")}`;
        const proxyResp = await fetch(`${llmProxyUrl}/v1/chat/completions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${llmApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: llmModel,
            messages: [
              {
                role: "user",
                content: [
                  {
                    type: "text",
                    text: "Распознай весь текст с этого ветеринарного документа без сокращений и верни только распознанный текст.",
                  },
                  {
                    type: "image_url",
                    image_url: { url: dataUrl },
                  },
                ],
              },
            ],
          }),
        });
        if (!proxyResp.ok) {
          res.status(502).json({ detail: "Ошибка сервиса распознавания" });
          return;
        }
        const proxyData: any = await proxyResp.json();
        const text = String(proxyData?.choices?.[0]?.message?.content || "").trim();
        res.json({ text });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(502).json({ detail: "Ошибка сервиса распознавания" });
        return;
      }
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: {
          parts: [
            { inlineData: { mimeType, data: photo.toString("base64") } },
            { text: "Распознай весь текст с этого документа без сокращений." },
          ],
        },
      });
      res.json({ text: (response.text || "").trim() });
    } catch {
      res.status(502).json({ detail: "Ошибка сервиса распознавания" });
    }
  });

  // 10. ЗНАКОМСТВА ДЛЯ ЖИВОТНЫХ (PET MATCH / TINDER FOR PETS)
  function speciesGroup(species: string): string {
    const s = (species || "").toLowerCase();
    if (/кошк|кот|котён/.test(s)) return "cat";
    if (/собак|пёс|пес|щенок|овчарк|корги|ретривер|бульдог/.test(s)) return "dog";
    if (/хомяк|грызун|крыс|морск/.test(s)) return "hamster";
    if (/птиц|попуг|канар/.test(s)) return "bird";
    if (/рыб/.test(s)) return "fish";
    if (/ящер|геккон|игуан/.test(s)) return "lizard";
    if (/зме|питон|уда/.test(s)) return "snake";
    return s.trim() || "other";
  }

  function yearsFromBirth(birthDate?: string | null): number | null {
    if (!birthDate) return null;
    const d = new Date(birthDate + "T12:00:00Z");
    if (!Number.isFinite(d.getTime())) return null;
    const diff = (Date.now() - d.getTime()) / (365.25 * 24 * 3600 * 1000);
    return diff >= 0 ? diff : null;
  }

  function computeRecommendation(activePet: PetRecord, activeProfile: any, candidate: any) {
    const mySpecies = activeProfile?.species || activePet.species || "";
    const myBreed = (activeProfile?.breed || activePet.breed || "").toLowerCase();
    const mySex = activeProfile?.sex || activePet.sex || "";
    const myBirth = activeProfile?.birth_date || activePet.birth_date || "";
    const myPurpose = activeProfile?.purpose || "Дружба и прогулки";

    const candSpecies = candidate.species || "";
    const candBreed = (candidate.breed || "").toLowerCase();
    const sameGroup = speciesGroup(mySpecies) === speciesGroup(candSpecies);

    let score = sameGroup ? 62 : 25;
    const reasons: string[] = [];

    if (sameGroup) {
      reasons.push(`Подходящий вид (${candSpecies})`);
    }

    // Breed similarity
    const myBreedWords = myBreed.split(/[\s,-]+/).filter((w: string) => w.length > 3);
    const exactBreed = myBreed && candBreed && (myBreed === candBreed || myBreedWords.some((w: string) => candBreed.includes(w)));
    if (exactBreed) {
      score += 22;
      reasons.push(`Совпадение породы: ${candidate.breed}`);
    } else if (sameGroup && candidate.breed && candidate.breed !== "Метис") {
      score += 8;
      reasons.push(`Порода: ${candidate.breed}`);
    }

    // Age similarity
    const myAge = yearsFromBirth(myBirth);
    const candAge = yearsFromBirth(candidate.birth_date);
    if (myAge !== null && candAge !== null) {
      const diff = Math.abs(myAge - candAge);
      if (diff <= 1.2) {
        score += 10;
        reasons.push("Идеально близкий возраст");
      } else if (diff <= 2.5) {
        score += 6;
        reasons.push("Подходящий возраст");
      }
    }

    // Vaccinations
    if (String(candidate.vaccinated || "").toLowerCase().startsWith("да")) {
      score += 4;
      reasons.push("Есть прививки");
    }

    // Sex / Purpose
    if (mySex && candidate.sex && mySex !== "Неизвестно" && candidate.sex !== "Неизвестно" && mySex !== candidate.sex) {
      score += 4;
      if (/вязк|пар/i.test(myPurpose) || /вязк|пар/i.test(candidate.purpose || "")) {
        reasons.push("Подходит для создания пары");
      }
    }

    return {
      match_score: Math.min(99, Math.max(35, Math.round(score))),
      match_reasons: reasons.slice(0, 4),
      same_species: sameGroup,
      same_breed: Boolean(exactBreed),
    };
  }

  function ensureMatchSeedData() {
    if (!Array.isArray(store.match_profiles)) store.match_profiles = [];
    if (!Array.isArray(store.match_decisions)) store.match_decisions = [];

    const communityProfiles = [
      {
        id: 901,
        pet_id: null,
        owner_id: 99,
        name: "Мишель",
        species: "Кошка",
        breed: "Британская короткошёрстная",
        birth_date: "2023-11-10",
        sex: "Самка",
        vaccinated: "Да, все по возрасту (Мультифел-4, Рабиес)",
        sterilized: "Нет",
        purpose: "Вязка / поиск пары",
        city: "Москва, Хамовники",
        bio: "Ласковая британская кошечка голубого окраса с родословной WCF. Спокойная, чистоплотная, с актуальными прививками. Ищем британского котика или друзей по породе.",
        owner_name: "Екатерина Смирнова",
        owner_contact: "Telegram: @ekaterina_britcat · +7 (916) 442-18-90",
        photo: null,
        is_published: true,
        created_at: new Date().toISOString(),
      },
      {
        id: 902,
        pet_id: null,
        owner_id: 99,
        name: "Оливер",
        species: "Кот",
        breed: "Шотландская прямоухая (Скоттиш-страйт)",
        birth_date: "2024-02-14",
        sex: "Самец",
        vaccinated: "Да, все по возрасту (Пуревакс)",
        sterilized: "Нет",
        purpose: "Вязка / поиск пары",
        city: "Москва, Сокольники",
        bio: "Интеллигентный шотландский страйт золотистого окраса. Отлично ладит с вислоухими кошечками, ветпаспорт и тесты на руках.",
        owner_name: "Дмитрий Волков",
        owner_contact: "Telegram: @dmitry_scottish · +7 (926) 715-33-04",
        photo: null,
        is_published: true,
        created_at: new Date().toISOString(),
      },
      {
        id: 903,
        pet_id: null,
        owner_id: 99,
        name: "Симба",
        species: "Кот",
        breed: "Британская короткошёрстная",
        birth_date: "2023-05-20",
        sex: "Самец",
        vaccinated: "Да, все по возрасту",
        sterilized: "Да",
        purpose: "Дружба и совместные игры",
        city: "Москва, Пресня",
        bio: "Крупный плюшевый британец, обожает интерактивные игрушки и когтеточки-комплексы. Будем рады знакомству с владельцами британцев по соседству!",
        owner_name: "Алина Морозова",
        owner_contact: "Telegram: @alina_simba · +7 (903) 558-92-11",
        photo: null,
        is_published: true,
        created_at: new Date().toISOString(),
      },
      {
        id: 904,
        pet_id: null,
        owner_id: 99,
        name: "Клео",
        species: "Кошка",
        breed: "Шотландская вислоухая",
        birth_date: "2024-05-01",
        sex: "Самка",
        vaccinated: "Да, все по возрасту",
        sterilized: "Да",
        purpose: "Дружба и прогулки",
        city: "Москва, Парк Горького",
        bio: "Нежная и любознательная кошечка, приучена к шлейке и переноске-рюкзаку. Ищем друзей для спокойных прогулок в тёплую погоду.",
        owner_name: "Максим Лебедев",
        owner_contact: "Telegram: @max_kleo · +7 (985) 210-64-77",
        photo: null,
        is_published: true,
        created_at: new Date().toISOString(),
      },
      {
        id: 905,
        pet_id: null,
        owner_id: 99,
        name: "Грета",
        species: "Собака",
        breed: "Немецкая овчарка",
        birth_date: "2022-09-12",
        sex: "Самка",
        vaccinated: "Да, все по возрасту (Нобивак DHPPi+RL)",
        sterilized: "Нет",
        purpose: "Дружба и совместные прогулки",
        city: "Москва, Измайловский парк",
        bio: "Воспитанная немецкая овчарка чепрачного окраса, диплом ОКД-1. Обожает активные пробежки в лесопарке и игру с пуллером.",
        owner_name: "Сергей Орлов",
        owner_contact: "Telegram: @sergey_gsd · +7 (915) 884-20-19",
        photo: null,
        is_published: true,
        created_at: new Date().toISOString(),
      },
      {
        id: 906,
        pet_id: null,
        owner_id: 99,
        name: "Бейли",
        species: "Собака",
        breed: "Вельш-корги пемброк",
        birth_date: "2024-09-05",
        sex: "Самка",
        vaccinated: "Да, все по возрасту (Эурикан)",
        sterilized: "Нет",
        purpose: "Совместные игры и прогулки",
        city: "Москва, Патриаршие пруды",
        bio: "Солнечная девочка корги рыже-белого окраса! Обожает компании других корги, догонялки на площадке и совместные фотосессии.",
        owner_name: "Мария Ковалёва",
        owner_contact: "Telegram: @maria_corgi · +7 (925) 339-47-82",
        photo: null,
        is_published: true,
        created_at: new Date().toISOString(),
      },
      {
        id: 907,
        pet_id: null,
        owner_id: 99,
        name: "Арчи",
        species: "Собака",
        breed: "Золотистый ретривер",
        birth_date: "2023-03-18",
        sex: "Самец",
        vaccinated: "Да, все по возрасту",
        sterilized: "Да",
        purpose: "Дружба и прогулки",
        city: "Москва, Воробьёвы горы",
        bio: "Самый дружелюбный голден ретривер в районе, отлично ладит со щенками и крупными собаками, обожает апортировку и воду.",
        owner_name: "Павел Соколов",
        owner_contact: "Telegram: @pavel_archie · +7 (905) 612-09-55",
        photo: null,
        is_published: true,
        created_at: new Date().toISOString(),
      },
      {
        id: 908,
        pet_id: null,
        owner_id: 99,
        name: "Рокки",
        species: "Собака",
        breed: "Вельш-корги кардиган",
        birth_date: "2024-04-12",
        sex: "Самец",
        vaccinated: "Да, все по возрасту",
        sterilized: "Нет",
        purpose: "Дружба и прогулки",
        city: "Москва, Парк Сокольники",
        bio: "Улыбчивый корги с пушистым хвостом! Всегда готов к вечерним прогулкам и играм в мяч.",
        owner_name: "Ольга Романова",
        owner_contact: "Telegram: @olga_rocky · +7 (916) 901-74-33",
        photo: null,
        is_published: true,
        created_at: new Date().toISOString(),
      },
    ];

    let changed = false;
    for (const cp of communityProfiles) {
      if (!store.match_profiles.some((p: any) => p.id === cp.id)) {
        store.match_profiles.push(cp);
        changed = true;
      }
    }

    // Clean up any previously auto-seeded user pet profiles or fake community incoming likes
    const beforeProfiles = store.match_profiles.length;
    store.match_profiles = store.match_profiles.filter(
      (mp: any) => !(mp.id >= 951 && mp.id <= 990) && mp.id !== 1117
    );
    if (store.match_profiles.length !== beforeProfiles) changed = true;

    const beforeDecisions = store.match_decisions.length;
    store.match_decisions = store.match_decisions.filter(
      (d: any) => !(d.from_profile_id >= 901 && d.from_profile_id <= 908) && !(d.from_pet_id >= 901 && d.from_pet_id <= 908)
    );
    if (store.match_decisions.length !== beforeDecisions) changed = true;

    if (changed) saveStore();
  }

  app.get("/api/v1/pets/:petId/match-data", requireUser, (req: Request, res: Response) => {
    ensureMatchSeedData();
    const petId = Number(req.params.petId);
    const pet = store.pets.find((p) => p.id === petId);
    if (!pet) {
      res.status(404).json({ detail: "Питомец не найден" });
      return;
    }

    const myProfile = store.match_profiles!.find((mp: any) => mp.pet_id === petId) || null;
    const myDecisions = store.match_decisions!.filter((d: any) => d.from_pet_id === petId);
    const swipedProfileIds = new Set(myDecisions.map((d: any) => Number(d.to_profile_id)));

    // Incoming likes to this active pet (only real likes from other users' pets)
    const incomingDecisions = store.match_decisions!.filter(
      (d: any) =>
        d.decision === "like" &&
        !(d.from_profile_id >= 901 && d.from_profile_id <= 908) &&
        (Number(d.to_pet_id) === petId || (myProfile && Number(d.to_profile_id) === Number(myProfile.id)))
    );

    const incomingLikes: any[] = [];
    const seenIncomingIds = new Set<number>();
    for (const inc of incomingDecisions) {
      const senderProfile =
        store.match_profiles!.find((mp: any) => mp.id === inc.from_profile_id) ||
        store.match_profiles!.find((mp: any) => mp.pet_id && mp.pet_id === inc.from_pet_id);
      if (!senderProfile || senderProfile.pet_id === petId || seenIncomingIds.has(senderProfile.id)) continue;
      seenIncomingIds.add(senderProfile.id);

      const myResponse = myDecisions.find((d: any) => Number(d.to_profile_id) === Number(senderProfile.id));
      if (myResponse?.decision === "skip") continue;

      const rec = computeRecommendation(pet, myProfile, senderProfile);
      incomingLikes.push({
        ...senderProfile,
        ...rec,
        my_decision: myResponse?.decision || "pending",
        is_mutual: myResponse?.decision === "like",
        liked_at: inc.created_at,
      });
    }

    // Profiles this active pet has liked
    const myLikes = myDecisions
      .filter((d: any) => d.decision === "like")
      .map((d: any) => {
        const target = store.match_profiles!.find((mp: any) => Number(mp.id) === Number(d.to_profile_id));
        if (!target) return null;
        const rec = computeRecommendation(pet, myProfile, target);
        const likedMeBack = incomingDecisions.some(
          (inc: any) =>
            Number(inc.from_profile_id) === Number(target.id) ||
            (target.pet_id && Number(inc.from_pet_id) === Number(target.pet_id))
        );
        return {
          ...target,
          ...rec,
          is_mutual: likedMeBack,
        };
      })
      .filter(Boolean);

    // Internal recommendation feed for this active pet (prioritizing same species, breed, age)
    const allCandidates = store
      .match_profiles!.filter(
        (mp: any) => mp.is_published !== false && mp.pet_id !== petId && !swipedProfileIds.has(Number(mp.id))
      )
      .map((mp: any) => {
        const rec = computeRecommendation(pet, myProfile, mp);
        const likedMe = incomingDecisions.some(
          (inc: any) =>
            Number(inc.from_profile_id) === Number(mp.id) ||
            (mp.pet_id && Number(inc.from_pet_id) === Number(mp.pet_id))
        );
        return {
          ...mp,
          ...rec,
          liked_me: likedMe,
        };
      })
      .sort((a: any, b: any) => b.match_score - a.match_score);

    const sameSpeciesCandidates = allCandidates.filter((c: any) => c.same_species);
    const recommendations = sameSpeciesCandidates.length > 0 ? sameSpeciesCandidates : allCandidates;

    res.json({
      my_profile: myProfile,
      recommendations,
      incoming_likes: incomingLikes,
      my_likes: myLikes,
      swiped_count: swipedProfileIds.size,
    });
  });

  app.post("/api/v1/pets/:petId/match-profile", requireUser, (req: Request, res: Response) => {
    ensureMatchSeedData();
    const u = (req as any).user as UserRecord;
    const petId = Number(req.params.petId);
    const pet = store.pets.find((p) => p.id === petId);
    if (!pet || !userHasPetAccess(petId, u.id)) {
      res.status(404).json({ detail: "Питомец не найден" });
      return;
    }

    const body = req.body || {};
    if (!body.owner_contact || !String(body.owner_contact).trim()) {
      res.status(400).json({ detail: "Укажите контакты хозяина для связи" });
      return;
    }

    let existing = store.match_profiles!.find((mp: any) => mp.pet_id === petId);
    if (existing) {
      Object.assign(existing, {
        name: String(body.name || pet.name).trim(),
        species: String(body.species || pet.species).trim(),
        breed: String(body.breed || pet.breed || "Метис").trim(),
        birth_date: body.birth_date || pet.birth_date || "",
        sex: body.sex || pet.sex || "Неизвестно",
        vaccinated: body.vaccinated || "Не указано",
        sterilized: body.sterilized || (pet.sterilized ? "Да" : "Нет"),
        purpose: body.purpose || "Дружба и прогулки",
        city: String(body.city || "").trim(),
        bio: String(body.bio || "").trim(),
        owner_name: String(body.owner_name || u.full_name || "Владелец").trim(),
        owner_contact: String(body.owner_contact).trim(),
        ...(body.photo ? { photo: body.photo } : {}),
        is_published: body.is_published !== false,
      });
    } else {
      existing = {
        id: nextId(),
        pet_id: petId,
        owner_id: u.id,
        name: String(body.name || pet.name).trim(),
        species: String(body.species || pet.species).trim(),
        breed: String(body.breed || pet.breed || "Метис").trim(),
        birth_date: body.birth_date || pet.birth_date || "",
        sex: body.sex || pet.sex || "Неизвестно",
        vaccinated: body.vaccinated || "Не указано",
        sterilized: body.sterilized || (pet.sterilized ? "Да" : "Нет"),
        purpose: body.purpose || "Дружба и прогулки",
        city: String(body.city || "").trim(),
        bio: String(body.bio || "").trim(),
        owner_name: String(body.owner_name || u.full_name || "Владелец").trim(),
        owner_contact: String(body.owner_contact).trim(),
        photo: body.photo || pet.photo_file_id || null,
        is_published: body.is_published !== false,
        created_at: new Date().toISOString(),
      };
      store.match_profiles!.push(existing);
    }

    if (body.photo) pet.photo_file_id = body.photo;
    saveStore();
    res.json(existing);
  });

  app.post("/api/v1/pets/:petId/match-decision", requireUser, (req: Request, res: Response) => {
    ensureMatchSeedData();
    const u = (req as any).user as UserRecord;
    const petId = Number(req.params.petId);
    if (!userHasPetAccess(petId, u.id)) {
      res.status(404).json({ detail: "Питомец не найден" });
      return;
    }

    const { target_profile_id, decision } = req.body || {};
    const targetId = Number(target_profile_id);
    const normDecision = decision === "like" ? "like" : "skip";
    const targetProfile = store.match_profiles!.find((mp: any) => Number(mp.id) === targetId);
    if (!targetProfile) {
      res.status(404).json({ detail: "Анкета не найдена" });
      return;
    }

    const myProfile = store.match_profiles!.find((mp: any) => mp.pet_id === petId);
    let rec = store.match_decisions!.find(
      (d: any) => Number(d.from_pet_id) === petId && Number(d.to_profile_id) === targetId
    );
    if (rec) {
      rec.decision = normDecision;
      rec.created_at = new Date().toISOString();
    } else {
      rec = {
        id: nextId(),
        from_pet_id: petId,
        from_profile_id: myProfile?.id || null,
        to_profile_id: targetId,
        to_pet_id: targetProfile.pet_id || null,
        decision: normDecision,
        created_at: new Date().toISOString(),
      };
      store.match_decisions!.push(rec);
    }

    const isMutual =
      normDecision === "like" &&
      store.match_decisions!.some(
        (d: any) =>
          d.decision === "like" &&
          (Number(d.from_profile_id) === targetId ||
            (targetProfile.pet_id && Number(d.from_pet_id) === Number(targetProfile.pet_id))) &&
          (Number(d.to_pet_id) === petId || (myProfile && Number(d.to_profile_id) === Number(myProfile.id)))
      );

    saveStore();
    res.json({
      status: "ok",
      decision: normDecision,
      is_mutual: isMutual,
      target_profile: targetProfile,
    });
  });

  app.post("/api/v1/pets/:petId/match-reset", requireUser, (req: Request, res: Response) => {
    ensureMatchSeedData();
    const petId = Number(req.params.petId);
    store.match_decisions = store.match_decisions!.filter(
      (d: any) => !(Number(d.from_pet_id) === petId && d.decision === "skip")
    );
    saveStore();
    res.json({ status: "ok" });
  });

  // OpenAPI JSON & Interactive Swagger UI / ReDoc
  app.get(["/openapi.json", "/api/v1/openapi.json"], (_req: Request, res: Response) => {
    const specPath = path.resolve(process.cwd(), "openapi.json");
    if (fs.existsSync(specPath)) {
      res.type("application/json").send(fs.readFileSync(specPath, "utf-8"));
      return;
    }
    res.json({ openapi: "3.0.3", info: { title: "PetCare API v1", version: "1.3.0" }, paths: {} });
  });

  app.get(["/docs", "/swagger", "/api/docs"], (_req: Request, res: Response) => {
    res.type("html").send(`<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>PetCare API v1 — Swagger UI</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  <style>
    body { margin: 0; background: #faf7f2; font-family: system-ui, -apple-system, sans-serif; }
    .topbar-custom { background: #203e31; color: #fff; padding: 12px 24px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
    .topbar-custom a { color: #d9f2e4; text-decoration: none; font-weight: 600; font-size: 14px; border: 1px solid rgba(255,255,255,0.25); padding: 6px 14px; border-radius: 8px; }
    .topbar-custom a:hover { background: rgba(255,255,255,0.1); }
  </style>
</head>
<body>
  <div class="topbar-custom">
    <div><strong>🐾 PetCare API v1</strong> — Интерактивная документация Swagger (OpenAPI 3.0)</div>
    <div style="display:flex;gap:10px">
      <a href="/redoc">Открыть ReDoc</a>
      <a href="/openapi.json" target="_blank">Скачать openapi.json</a>
      <a href="/">← Вернуться в приложение</a>
    </div>
  </div>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.onload = () => {
      window.ui = SwaggerUIBundle({
        url: '/openapi.json',
        dom_id: '#swagger-ui',
        deepLinking: true,
        persistAuthorization: true,
      });
    };
  </script>
</body>
</html>`);
  });

  app.get("/redoc", (_req: Request, res: Response) => {
    res.type("html").send(`<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>PetCare API v1 — ReDoc</title>
</head>
<body style="margin:0">
  <redoc spec-url="/openapi.json"></redoc>
  <script src="https://cdn.redoc.ly/redoc/latest/bundles/redoc.standalone.js"></script>
</body>
</html>`);
  });

  // Mount Vite dev server middleware
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`PetCare Full-Stack Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
