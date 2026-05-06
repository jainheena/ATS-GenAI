const mongoose = require("mongoose")

async function connectToDB(){
    try{
        await mongoose.connect(process.env.MONGO_URI,{
            serverSelectionTimeoutMS: 30000
        })

        console.log("Connected to database")        
    }
    catch(err){
        console.log("MongoDB connection error:")
        console.log(err.message)
    }
}

module.exports = connectToDB