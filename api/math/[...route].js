const {createHandler}=require('../../server/handler.cjs');
const {getServices}=require('../../server/firebase.cjs');
// Temporary student answer key. Remove the opt-in here to return to staff only.
module.exports=createHandler({getServices,studentAnswerKey:true});
