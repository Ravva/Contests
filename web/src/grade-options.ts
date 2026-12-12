// This only limits the menu; a contest may admit other grades too.
export const gradeOptions = [
  {value:"all", label:"Все классы"},
  ...[7,8,9,10,11].map(grade => ({value:String(grade), label:`${grade} класс`})),
];
