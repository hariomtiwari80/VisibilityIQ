import {Schema,model} from 'mongoose'

const userSchema=new Schema({
    name:{
        type:String,
        trim:true,
        minlength:3,
        maxlength:80
    },
    email:{
        type:String,
        required:true,
        unique:true,
        lowercase:true,
        trim:true
    },
    password:{
        type:String,
        required:true
    },
    role:{
        type:String,
        enum:['user','admin'],
        default:'user'
    },
    isEmailVerified:{
        type:Boolean,
        default:false
    },
    twoFactorEnabled:{
        type:Boolean,
        default:false
    },
    twoFactorSecret:{
        type:String,
        default:undefined
    },
    tokenVersion:{
        type:Number,
        default:0
    },
    resetPasswordToken:{
        type:String,
        default:undefined
    },
    resetPasswordExpires:{
        type:Date,
        default:undefined
    }
},{
    timestamps:true
})

export const User=model('user',userSchema)