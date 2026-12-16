import { HttpError, json, body, text } from './http.js';
const statuses = ['todo', 'in_progress', 'done'];
const priorities = ['low', 'medium', 'high'];
function choice(value, values) {
  if (!values.includes(value)) throw new HttpError(400, 'Invalid value');
  return value;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function values(db, table, data, owner) {
  if (table === 'projects') return [text(data.name, 100)];
  const project = data.project_id ?? null;
  if (project !== null) {
    if (typeof project !== 'string' || !uuid.test(project)) {
      throw new HttpError(400, 'Invalid project');
    }
    const row = await db.prepare(`SELECT id FROM projects
      WHERE id = ? AND owner_id = ?`).bind(project, owner).first();
    if (!row) throw new HttpError(404, 'Project not found');
  }
  return [text(data.title, 150), text(data.description ?? '', 2000, false),
    choice(data.status ?? 'todo', statuses),
    choice(data.priority ?? 'medium', priorities), project];
}
function publicRow(row) {
  if (!('projectId' in row)) return row;
  const { projectId, ...rest } = row;
  return { ...rest, project_id: projectId };
}
export async function resourceRoute(request, db, path, owner) {
  const match = path.match(/^\/api\/(tasks|projects)(?:\/([^/]+))?$/);
  if (!match) throw new HttpError(404, 'Not found');
  const [, table, rawId] = match;
  const id = rawId ?? null;
  if (id !== null && !uuid.test(id)) {
    throw new HttpError(400, 'Invalid id');
  }
  const method = request.method;
  const fields = table === 'projects' ? ['name'] :
    ['title', 'description', 'status', 'priority', 'projectId'];
  if (method === 'GET' && id === null) {
    const { results } = await db.prepare(`SELECT * FROM ${table}
      WHERE owner_id = ? ORDER BY createdAt DESC`).bind(owner).all();
    return json(results.map(publicRow));
  }
  if (method === 'GET' && id !== null) {
    const row = await db.prepare(`SELECT * FROM ${table}
      WHERE id = ? AND owner_id = ?`).bind(id, owner).first();
    if (!row) throw new HttpError(404, 'Not found');
    return json(publicRow(row));
  }

  if (method === 'POST' && id === null) {
    const v = await values(db, table, await body(request), owner);
    const timestamp = new Date().toISOString();
    const placeholders = fields.map(() => '?').join(', ');
    const row = await db.prepare(`INSERT INTO ${table}
      (${fields.join(', ')}, owner_id, id, createdAt, updatedAt)
      VALUES (${placeholders}, ?, ?, ?, ?) RETURNING *`)
      .bind(...v, owner, crypto.randomUUID(), timestamp, timestamp).first();
    return json(publicRow(row), 201);
  }
  if (method === 'PUT' && id !== null) {
    const v = await values(db, table, await body(request), owner);
    const assignments = fields.map(f => `${f} = ?`).join(', ');
    const row = await db.prepare(`UPDATE ${table} SET ${assignments}, updatedAt = ?
      WHERE id = ? AND owner_id = ? RETURNING *`)
      .bind(...v, new Date().toISOString(), id, owner).first();
    if (!row) throw new HttpError(404, 'Not found');
    return json(publicRow(row));
  }
  if (method === 'DELETE' && id !== null) {
    const guard = table === 'projects'
      ? ' AND NOT EXISTS (SELECT 1 FROM tasks WHERE projectId = projects.id)'
      : '';
    const result = await db.prepare(`DELETE FROM ${table}
      WHERE id = ? AND owner_id = ?${guard}`).bind(id, owner).run();
    if (!result.meta.changes && table === 'projects') {
      const own = await db.prepare('SELECT id FROM projects WHERE id = ? AND owner_id = ?')
        .bind(id, owner).first();
      if (own) throw new HttpError(409, 'Проєкт містить завдання');
    }
    if (!result.meta.changes) throw new HttpError(404, 'Not found');
    return json({ ok: true });
  }
  throw new HttpError(405, 'Method not allowed');
}
