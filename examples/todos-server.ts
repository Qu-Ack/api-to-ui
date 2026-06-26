import express, { type Request, type Response } from "express";

const app = express();
app.use(express.json());

interface Todo {
  id: number;
  userId: number;
  title: string;
  completed: boolean;
}

let nextId = 6;
const todos: Todo[] = [
  { id: 1, userId: 1, title: "Buy groceries",        completed: false },
  { id: 2, userId: 1, title: "Walk the dog",          completed: true  },
  { id: 3, userId: 2, title: "Finish project report", completed: false },
  { id: 4, userId: 2, title: "Call the dentist",      completed: false },
  { id: 5, userId: 1, title: "Read a book",           completed: true  },
];

// GET /todos
app.get("/todos", (req: Request, res: Response) => {
  let result = [...todos];

  if (req.query.userId !== undefined) {
    const uid = Number(req.query.userId);
    result = result.filter((t) => t.userId === uid);
  }
  if (req.query.completed !== undefined) {
    const done = req.query.completed === "true";
    result = result.filter((t) => t.completed === done);
  }

  res.json(result);
});

// POST /todos
app.post("/todos", (req: Request, res: Response) => {
  const { title, userId, completed = false } = req.body as Partial<Todo>;

  if (!title || userId === undefined) {
    res.status(400).json({ error: "title and userId are required" });
    return;
  }

  const todo: Todo = { id: nextId++, userId: Number(userId), title, completed: Boolean(completed) };
  todos.push(todo);
  res.status(201).json(todo);
});

// GET /todos/:id
app.get("/todos/:id", (req: Request, res: Response) => {
  const todo = todos.find((t) => t.id === Number(req.params.id));
  if (!todo) {
    res.status(404).json({ error: "Todo not found" });
    return;
  }
  res.json(todo);
});

// PUT /todos/:id
app.put("/todos/:id", (req: Request, res: Response) => {
  const idx = todos.findIndex((t) => t.id === Number(req.params.id));
  if (idx === -1) {
    res.status(404).json({ error: "Todo not found" });
    return;
  }

  const { title, completed } = req.body as Partial<Todo>;
  if (title !== undefined)     todos[idx].title = title;
  if (completed !== undefined) todos[idx].completed = Boolean(completed);

  res.json(todos[idx]);
});

// DELETE /todos/:id
app.delete("/todos/:id", (req: Request, res: Response) => {
  const idx = todos.findIndex((t) => t.id === Number(req.params.id));
  if (idx === -1) {
    res.status(404).json({ error: "Todo not found" });
    return;
  }

  const [deleted] = todos.splice(idx, 1);
  res.json({ message: `Deleted todo "${deleted.title}"`, deleted });
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Todos API running at http://localhost:${PORT}`);
  console.log("\nSeeded todos:");
  todos.forEach((t) =>
    console.log(`  [${t.id}] ${t.title} (user ${t.userId}) — ${t.completed ? "done" : "pending"}`)
  );
});
