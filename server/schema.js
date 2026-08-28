export const reportSchema = {
  type: 'object', additionalProperties: false,
  properties: {
    category:{type:'string',enum:['financial fraud','social media','hacking','online harassment','identity theft','other']},
    incidentDateTime:{type:'string',maxLength:300}, description:{type:'string',maxLength:4000}, platform:{type:'string',maxLength:300},
    financialLoss:{type:'string',maxLength:200}, contactMethod:{type:'string',maxLength:300}, paymentMethod:{type:'string',maxLength:300},
    transactionRefs:{type:'array',items:{type:'string',maxLength:200},maxItems:10}, suspectInfo:{type:'string',maxLength:800},
    victimContact:{type:'string',maxLength:300}, evidence:{type:'array',items:{type:'string',maxLength:500},maxItems:20}, draftSummary:{type:'string',maxLength:6000}
  }
};

export const extractionSchema = {type:'object',additionalProperties:false,required:['field','value','confidence','still_missing'],properties:{field:{type:'string'},value:{},confidence:{type:'number',minimum:0,maximum:1},still_missing:{type:'array',items:{type:'string'}}}};
