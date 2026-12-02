import { SQLiteDatabase } from 'expo-sqlite';

export interface Expense {
  id: number;
  title: string;
  amount: number;
  category: string;
  date: string;
}

const VALID_CATEGORIES = ['Food', 'Transport', 'Bills', 'Other'];

export async function initDatabase(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      amount REAL NOT NULL,
      category TEXT NOT NULL,
      date TEXT NOT NULL
    );
  `);
}

function validateExpenseInput(title: string, amount: number, category: string): {
  cleanTitle: string;
  cleanAmount: number;
  cleanCategory: string;
} {
  const cleanTitle = title.trim();
  const cleanAmount = Number(amount);
  const cleanCategory = VALID_CATEGORIES.includes(category) ? category : 'Other';

  if (!cleanTitle) {
    throw new Error('Expense title is required.');
  }
  if (Number.isNaN(cleanAmount) || cleanAmount <= 0) {
    throw new Error('Amount must be a number greater than 0.');
  }

  return { cleanTitle, cleanAmount, cleanCategory };
}

export async function addExpense(
  db: SQLiteDatabase,
  title: string,
  amount: number,
  category: string
): Promise<number> {
  const { cleanTitle, cleanAmount, cleanCategory } = validateExpenseInput(
    title,
    amount,
    category
  );
  const date = new Date().toISOString().split('T')[0];

  const result = await db.runAsync(
    'INSERT INTO expenses (title, amount, category, date) VALUES (?, ?, ?, ?)',
    [cleanTitle, cleanAmount, cleanCategory, date]
  );

  return result.lastInsertRowId;
}

export async function updateExpense(
  db: SQLiteDatabase,
  id: number,
  title: string,
  amount: number,
  category: string
): Promise<void> {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Invalid expense ID.');
  }

  const { cleanTitle, cleanAmount, cleanCategory } = validateExpenseInput(
    title,
    amount,
    category
  );

  await db.runAsync(
    'UPDATE expenses SET title = ?, amount = ?, category = ? WHERE id = ?',
    [cleanTitle, cleanAmount, cleanCategory, id]
  );
}

export async function deleteExpense(db: SQLiteDatabase, id: number): Promise<void> {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Invalid expense ID.');
  }

  await db.runAsync('DELETE FROM expenses WHERE id = ?', [id]);
}

function buildFilterWhereClause(
  selectedFilter: string,
  searchQuery: string
): { whereSql: string; params: (string | number)[] } {
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (selectedFilter && selectedFilter !== 'All') {
    conditions.push('category = ?');
    params.push(selectedFilter);
  }

  const trimmedSearch = searchQuery.trim();
  if (trimmedSearch.length > 0) {
    conditions.push('LOWER(title) LIKE LOWER(?)');
    params.push(`%${trimmedSearch}%`);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  return { whereSql, params };
}

export async function getFilteredExpenses(
  db: SQLiteDatabase,
  selectedFilter: string,
  searchQuery: string
): Promise<Expense[]> {
  const { whereSql, params } = buildFilterWhereClause(selectedFilter, searchQuery);
  const rows = await db.getAllAsync<Expense>(
    `SELECT id, title, amount, category, date FROM expenses ${whereSql} ORDER BY id DESC`,
    params
  );
  return rows;
}

export async function getFilteredTotal(
  db: SQLiteDatabase,
  selectedFilter: string,
  searchQuery: string
): Promise<number> {
  const { whereSql, params } = buildFilterWhereClause(selectedFilter, searchQuery);
  const row = await db.getFirstAsync<{ total: number | null }>(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM expenses ${whereSql}`,
    params
  );
  return row?.total ?? 0;
}