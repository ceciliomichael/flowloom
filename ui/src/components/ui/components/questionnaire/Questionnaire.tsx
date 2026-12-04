"use client";
import { useId } from "react";
import { Checkbox } from "../checkbox/Checkbox";
import { RadioGroup, type RadioOption } from "../radio-group/RadioGroup";
import { cx } from "../../utilities/classes";
import type { RootProps, ValueState } from "../../utilities/types";
import { useControllableState } from "../../utilities/useControllableState";
import s from "./Questionnaire.module.css";

export interface Question {
  id: string;
  label: string;
  description?: string;
  type: "single" | "multiple";
  options: RadioOption[];
  disabled?: boolean;
  variant?: "default" | "card";
}
export type QuestionnaireAnswers = Record<string, string | string[]>;
export interface QuestionnaireProps
  extends RootProps<"div", "onChange">,
    ValueState<QuestionnaireAnswers> {
  questions: Question[];
  disabled?: boolean;
}

function QuestionField({
  question,
  answer,
  onChange,
  disabled,
}: {
  question: Question;
  answer: string | string[] | undefined;
  onChange: (answer: string | string[]) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const inactive = disabled || question.disabled;
  const choices = Array.isArray(answer) ? answer : [];
  return (
    <div className={s.question}>
      {question.type === "single" ? (
        <RadioGroup
          label={question.label}
          description={question.description}
          value={typeof answer === "string" ? answer : ""}
          options={question.options}
          variant={question.variant}
          disabled={inactive}
          onValueChange={onChange}
        />
      ) : (
        <fieldset
          className={s.options}
          disabled={inactive}
          aria-describedby={question.description ? id : undefined}
        >
          <legend>{question.label}</legend>
          {question.description && (
            <p id={id} className={s.description}>
              {question.description}
            </p>
          )}
          {question.options.map((option) => (
            <Checkbox
              key={option.value}
              label={option.label}
              variant={question.variant}
              checked={choices.includes(option.value)}
              disabled={option.disabled || inactive}
              onCheckedChange={(checked) =>
                onChange(
                  checked
                    ? [...choices, option.value]
                    : choices.filter((value) => value !== option.value),
                )
              }
            />
          ))}
        </fieldset>
      )}
    </div>
  );
}
export function Questionnaire({
  questions,
  value: controlled,
  defaultValue = {},
  onValueChange,
  disabled,
  className,
  ...props
}: QuestionnaireProps) {
  const [answers, setAnswers] = useControllableState(
    controlled,
    defaultValue,
    onValueChange,
  );
  return (
    <div {...props} className={cx(s.root, className)}>
      {questions.map((question) => (
        <QuestionField
          key={question.id}
          question={question}
          answer={answers[question.id]}
          disabled={disabled}
          onChange={(answer) =>
            setAnswers({ ...answers, [question.id]: answer })
          }
        />
      ))}
    </div>
  );
}
