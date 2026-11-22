import express from "express";
import cors from "cors";

const app=express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({extended:true}));

app.get("/",(req,res)=>{
    res.status(200).json({
        success:true,
        message:"Express server is running"
    });
});

export default app;