// THE AGENT'S TOOLS
// The model never runs these functions. It only asks for one by name,
// and our code (agentLoop.js) runs it and sends back the result.
import { z } from "zod";
import { parse, derivative, FunctionNode } from "mathjs";

// SAFE MATH
// mathjs reads formulas without eval(). We also allow only simple formulas in x,
// because the text comes from a model and must not be trusted.
const ALLOWED_FUNCTIONS = [
  "sin", "cos", "tan", "sec", "csc", "cot", "asin", "acos", "atan",
  "exp", "log", "log10", "sqrt", "abs",
];
const ALLOWED_NAMES = ["x", "e", "pi"];
const ALLOWED_NODES = [
  "ConstantNode", "SymbolNode", "OperatorNode", "ParenthesisNode", "FunctionNode",
];

const parseFormula = (text) => {
  // In mathjs, log(x) is the natural logarithm and ln(x) does not exist
  const formula = parse(text).transform((node) =>
    node.type === "FunctionNode" && node.fn.name === "ln"
      ? new FunctionNode("log", node.args)
      : node
  );
  formula.traverse((node, path) => {
    if (!ALLOWED_NODES.includes(node.type)) {
      throw new Error(`"${node}" is not allowed. Use a simple formula in x.`);
    }
    // path "fn" is the name of a function, which is checked below
    if (
      node.type === "SymbolNode" &&
      path !== "fn" &&
      !ALLOWED_NAMES.includes(node.name)
    ) {
      throw new Error(`Unknown name "${node.name}". Use x, and * to multiply.`);
    }
    if (
      node.type === "FunctionNode" &&
      !ALLOWED_FUNCTIONS.includes(node.fn.name)
    ) {
      throw new Error(`Unknown function "${node.fn}". Use * to multiply.`);
    }
    if (node.type === "FunctionNode" && node.args.length !== 1) {
      throw new Error(`"${node}" must have exactly one input.`);
    }
  });
  return formula;
};

const isRealNumber = (value) => Number.isFinite(value); // false for complex numbers
const isClose = (a, b) =>
  Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

const TEST_POINTS = [-2.3, -1.1, -0.7, -0.4, 0.3, 0.6, 0.9, 1.6, 2.9];

// Two formulas can look different and still be equal, so compare their values.
// This is strong evidence, but not a formal proof.
const checkDerivative = ({ expression, studentAnswer }) => {
  const original = parseFormula(expression);
  const correct = derivative(original, "x");
  const student = parseFormula(studentAnswer);

  const comparisons = TEST_POINTS.map((x) => ({
    x,
    original: original.evaluate({ x }),
    correct: correct.evaluate({ x }),
    student: student.evaluate({ x }),
  })).filter((p) => isRealNumber(p.original) && isRealNumber(p.correct));

  if (comparisons.length < 3) {
    throw new Error("Not enough points where this function is defined.");
  }
  const mismatch = comparisons.find(
    (p) => !isRealNumber(p.student) || !isClose(p.correct, p.student)
  );
  return {
    isCorrect: !mismatch,
    correctDerivative: correct.toString(),
    pointsChecked: comparisons.length,
    ...(mismatch && {
      mismatch: {
        x: mismatch.x,
        correct: mismatch.correct,
        student: String(mismatch.student),
      },
    }),
  };
};

const evaluateExpression = ({ expression, x }) => {
  const value = parseFormula(expression).evaluate({ x });
  if (!isRealNumber(value)) {
    throw new Error(`The expression has no real value at x = ${x}.`);
  }
  return { value };
};

// Information the model cannot know, because it exists only in our app
const RUBRIC = {
  scoring: "Pass mark: 60. Correct result: 60 points. Clear method: 40 points.",
  notation: "Equivalent forms are accepted. The answer does not need to be simplified.",
  late_work: "10 points are removed for each day late, up to 3 days.",
};

// VERIFICATION
// The model may not grade by "feeling": its verdict must match a real check.
const submitAnswer = ({ answer, verdict }, earlierResults) => {
  if (verdict !== "not_graded") {
    const check = earlierResults.findLast((r) => r.tool === "check_derivative");
    if (!check) {
      throw new Error("Rejected: call check_derivative before giving a verdict.");
    }
    if (check.output.isCorrect !== (verdict === "correct")) {
      throw new Error(
        `Rejected: the verdict "${verdict}" does not match check_derivative, which returned isCorrect: ${check.output.isCorrect}.`
      );
    }
  }
  return { answer, verdict };
};

const formula = z
  .string()
  .min(1)
  .max(200)
  .describe("Formula in x, for example 3*x^2 + sin(x). Always write * to multiply");

// name -> description + input schema (both sent to the model) + the real function
//
// STUDENT TASK 1: add your own tool here, for example simplify_expression.
//   1. Write a function that takes an object and returns an object (see
//      evaluateExpression above). Read formulas with parseFormula, never eval().
//   2. Add an entry with a description, a Zod schema and "run".
//   3. Ask the Agent Lab a question that needs it. The description is all the
//      model knows about your tool, so if it is not chosen, improve that text.
const TOOLS = {
  check_derivative: {
    description:
      "Checks whether a student's answer is the derivative of an expression. Accepts equivalent forms.",
    schema: z.object({
      expression: formula,
      studentAnswer: formula,
    }),
    run: checkDerivative,
  },
  evaluate_expression: {
    description: "Calculates the exact value of an expression at a given x.",
    schema: z.object({
      expression: formula,
      x: z.number().describe("Use 0 if the expression does not contain x"),
    }),
    run: evaluateExpression,
  },
  get_rubric: {
    description: "Looks up this course's grading rules.",
    schema: z.object({ section: z.enum(["scoring", "notation", "late_work"]) }),
    run: ({ section }) => ({ rule: RUBRIC[section] }),
  },
  submit_answer: {
    description:
      "Sends the final answer to the student and ends the task. Call it alone, after the other tools.",
    schema: z.object({
      answer: z.string().min(1).describe("Short, friendly answer to the student. Plain text, no LaTeX"),
      verdict: z
        .enum(["correct", "incorrect", "not_graded"])
        .describe("Use not_graded if the student did not ask to check an answer"),
    }),
    run: submitAnswer,
  },
};

// What the model sees: names, descriptions and schemas, never the code
export const toolDeclarations = Object.entries(TOOLS).map(([name, tool]) => ({
  name,
  description: tool.description,
  parametersJsonSchema: z.toJSONSchema(tool.schema),
}));

// STUDENT TASK 2 starts here: AdaptiveExam.jsx can import runTool and call
// runTool({ name: "check_derivative", args: { expression, studentAnswer } }, []).
// Runs one tool call. A failure is returned, not thrown,
// so the model can read the error and correct itself.
export function runTool(call, earlierResults) {
  try {
    const tool = Object.hasOwn(TOOLS, call.name) ? TOOLS[call.name] : null;
    if (!tool) throw new Error(`There is no tool called "${call.name}".`);
    const args = tool.schema.safeParse(call.args ?? {});
    if (!args.success) throw new Error(z.prettifyError(args.error));
    return { output: tool.run(args.data, earlierResults) };
  } catch (error) {
    return { error: error.message };
  }
}
